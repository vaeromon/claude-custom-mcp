import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { checkArgs } from "./validate.js";

function authorized(header, key) {
  const a = Buffer.from(String(header ?? ""));
  const b = Buffer.from(`Bearer ${key}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1_000_000) throw new Error("Body too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString() || "{}");
}

// Runs a tool with a time limit. The handler receives { signal }; when the limit
// passes or the caller disconnects, the signal aborts so the tool can stop.
async function runTool(tool, args, name, timeoutMs, response) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Tool ${name} timed out after ${timeoutMs} ms`)), timeoutMs);
  const onClose = () => {
    if (!response.writableEnded) controller.abort(new Error("Caller disconnected"));
  };
  response.on("close", onClose);

  const aborted = new Promise((_, reject) => {
    controller.signal.addEventListener("abort", () => reject(controller.signal.reason), { once: true });
  });
  try {
    return await Promise.race([Promise.resolve().then(() => tool.handler(args, { signal: controller.signal })), aborted]);
  } finally {
    clearTimeout(timer);
    response.off("close", onClose);
  }
}

export function startServer(config, tools) {
  const timeoutMs = config.toolTimeoutMs ?? 14000;
  const maxConcurrent = config.maxConcurrent ?? 4;
  let running = 0;

  const server = createServer(async (request, response) => {
    // Serialize first: if the body cannot be serialized (BigInt, circular), nothing was written yet.
    const send = (status, body) => {
      if (response.destroyed || response.headersSent) return;
      const payload = JSON.stringify(body);
      response.writeHead(status, { "content-type": "application/json" });
      response.end(payload);
    };

    if (!authorized(request.headers.authorization, config.key)) {
      return send(401, { error: "Unauthorized" });
    }

    try {
      if (request.method === "GET" && request.url === "/health") {
        return send(200, { server: "termux", uptime_seconds: Math.round(process.uptime()), running, node: process.version });
      }

      if (request.method === "POST" && request.url === "/call") {
        const { name, args = {} } = await readJson(request);
        const tool = typeof name === "string" ? tools.get(name) : undefined;
        if (!tool) return send(404, { error: `Tool ${name} not found on Termux agent` });

        const problem = checkArgs(tool.inputSchema, args);
        if (problem) return send(400, { error: `Invalid arguments: ${problem}` });
        if (running >= maxConcurrent) return send(429, { error: "Agent is busy, try again shortly" });

        running++;
        try {
          const result = await runTool(tool, args, name, timeoutMs, response);
          return send(200, { result: result ?? "done" });
        } finally {
          running--;
        }
      }

      send(404, { error: "Not found" });
    } catch (error) {
      try {
        send(error instanceof SyntaxError ? 400 : 500, { error: String(error?.message ?? error) });
      } catch {
        response.destroy();
      }
    }
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(config.port, "127.0.0.1", () => resolve(server));
  });
}
