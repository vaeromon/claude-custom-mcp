import workerTools from "../tools/index.js";
import { serverName } from "./config.js";
import { readTermux, requestTermux } from "./termux.js";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

const reply = (id, result) => Response.json({ jsonrpc: "2.0", id, result });
const fail = (id, code, message) => Response.json({ jsonrpc: "2.0", id, error: { code, message } });
const text = (value, isError = false) => ({
  content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
  isError
});
const describe = ({ name, description, inputSchema }) => ({
  name,
  description,
  inputSchema: inputSchema ?? { type: "object", properties: {} }
});

async function listTools(env) {
  const local = workerTools.map(describe);
  const taken = new Set(local.map((t) => t.name));
  const remote = (await readTermux(env))?.tools ?? [];
  return [...local, ...remote.filter((t) => !taken.has(t.name)).map(describe)];
}

async function callTool(env, name, args) {
  const local = workerTools.find((t) => t.name === name);
  try {
    if (local) return text(await local.handler(args, { env }));
    const { result } = await requestTermux(env, "/call", {
      method: "POST",
      body: JSON.stringify({ name, args })
    });
    return text(result);
  } catch (error) {
    return text(`Failed to run ${name}: ${error.message}`, true);
  }
}

export async function handleMcp(request, env) {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { allow: "POST" } });
  }

  const message = await request.json().catch(() => null);
  if (!message || typeof message.method !== "string") return fail(null, -32600, "Invalid request");

  const { id, method, params = {} } = message;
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
      return reply(id, { tools: await listTools(env) });
    case "tools/call":
      return reply(id, await callTool(env, params.name, params.arguments ?? {}));
    default:
      return fail(id, -32601, "Method not found");
  }
}
