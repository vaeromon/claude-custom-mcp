import { NAME_PATTERN, isPlainObject } from "./validate.js";

const MAX_TOOLS = 100;
const DEFAULT_SCHEMA = { type: "object", properties: {} };

// Normalize one tool definition, or return null when it is unusable.
export function sanitizeTool(tool) {
  if (!isPlainObject(tool) || typeof tool.name !== "string" || !NAME_PATTERN.test(tool.name)) return null;
  const schema = isPlainObject(tool.inputSchema) && tool.inputSchema.type === "object" ? tool.inputSchema : DEFAULT_SCHEMA;
  const description = typeof tool.description === "string" ? tool.description.slice(0, 2000) : "";
  return { name: tool.name, description, inputSchema: schema };
}

// Definitions come from another machine, so never trust their shape.
export function sanitizeTools(list, limit = MAX_TOOLS) {
  const tools = [];
  const rejected = [];
  const seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    const label = String(raw?.name ?? "(unnamed)").slice(0, 80);
    const tool = sanitizeTool(raw);
    if (!tool) rejected.push(`${label}: invalid name or shape`);
    else if (seen.has(tool.name)) rejected.push(`${label}: duplicate name`);
    else if (tools.length >= limit) rejected.push(`${label}: more than ${limit} tools`);
    else {
      seen.add(tool.name);
      tools.push(tool);
    }
  }
  return { tools, rejected };
}

// Turn a handler's return value into an MCP tool result.
export function formatResult(value, isError, maxChars) {
  let output;
  if (typeof value === "string") output = value;
  else if (value === undefined || value === null) output = "done";
  else output = JSON.stringify(value, null, 2) ?? String(value);
  if (output.length > maxChars) output = `${output.slice(0, maxChars)}\n...[truncated ${output.length - maxChars} characters]`;
  return { content: [{ type: "text", text: output }], isError };
}

// Validate a /termux/register request body. Pure, so it can be tested in Node.
export function parseRegistration(raw, env) {
  if (raw.length > 1_000_000) return { status: 413, error: "body too large" };
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return { status: 400, error: "invalid JSON" };
  }

  let url;
  try {
    url = new URL(body?.url);
  } catch {
    return { status: 400, error: "invalid url" };
  }
  const secure = url.protocol === "https:" || (url.protocol === "http:" && env.ALLOW_INSECURE_TUNNEL === "true");
  if (!secure || url.username || url.password) return { status: 400, error: "url must be https without credentials" };

  const { tools, rejected } = sanitizeTools(body.tools);
  return { status: 200, url: `${url.origin}${url.pathname}`.replace(/\/$/, ""), tools, rejected };
}
