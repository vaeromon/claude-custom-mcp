import workerTools from "../tools/index.js";
import { maxResultChars, serverName } from "./config.js";
import { readTermux, requestTermux } from "./termux.js";
import { formatResult, sanitizeTool, sanitizeTools } from "./tools.js";
import { checkArgs, isPlainObject } from "./validate.js";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

const reply = (id, result) => Response.json({ jsonrpc: "2.0", id, result });
const fail = (id, code, message) => Response.json({ jsonrpc: "2.0", id, error: { code, message } });

// Worker tools, validated once. Invalid or duplicate names are skipped, first one wins.
const LOCAL = new Map();
for (const tool of workerTools) {
  const definition = sanitizeTool(tool);
  if (!definition) console.warn(`Skipping Worker tool with invalid name: ${tool?.name}`);
  else if (LOCAL.has(definition.name)) console.warn(`Duplicate Worker tool "${definition.name}" ignored`);
  else LOCAL.set(definition.name, { definition, tool });
}

async function remoteTools(env) {
  const data = await readTermux(env).catch(() => null);
  return sanitizeTools(data?.tools).tools.filter((t) => !LOCAL.has(t.name));
}

async function callTool(env, name, args, local) {
  const max = maxResultChars(env);
  try {
    if (local) {
      const problem = checkArgs(local.definition.inputSchema, args);
      if (problem) return formatResult(`Invalid arguments for ${name}: ${problem}`, true, max);
      return formatResult(await local.tool.handler(args, { env }), false, max);
    }
    const { result } = await requestTermux(env, "/call", { method: "POST", body: JSON.stringify({ name, args }) });
    return formatResult(result, false, max);
  } catch (error) {
    return formatResult(`Failed to run ${name}: ${error.message}`, true, max);
  }
}

export async function handleMcp(request, env) {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { allow: "POST" } });
  }

  let message;
  try {
    message = await request.json();
  } catch {
    return fail(null, -32700, "Parse error");
  }
  if (Array.isArray(message)) return fail(null, -32600, "Batch requests are not supported");
  if (!isPlainObject(message) || typeof message.method !== "string") return fail(null, -32600, "Invalid request");

  const { id, method } = message;
  const params = isPlainObject(message.params) ? message.params : {};
  if (id === undefined) return new Response(null, { status: 202 });

  switch (method) {
    case "initialize":
      return reply(id, {
        protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: serverName(env), version: "1.0.0" }
      });
    case "ping":
      return reply(id, {});
    case "tools/list":
      return reply(id, { tools: [...[...LOCAL.values()].map((t) => t.definition), ...(await remoteTools(env))] });
    case "tools/call": {
      if (typeof params.name !== "string") return fail(id, -32602, "Missing tool name");
      const args = params.arguments ?? {};
      if (!isPlainObject(args)) return fail(id, -32602, "arguments must be an object");
      const local = LOCAL.get(params.name);
      if (!local && !(await remoteTools(env)).some((t) => t.name === params.name)) {
        return fail(id, -32602, `Unknown tool: ${params.name}`);
      }
      return reply(id, await callTool(env, params.name, args, local));
    }
    default:
      return fail(id, -32601, "Method not found");
  }
}
