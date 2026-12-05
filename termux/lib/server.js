import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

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

export function startServer(config, tools) {
  const server = createServer(async (request, response) => {
    const send = (status, body) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    };

    if (!authorized(request.headers.authorization, config.key)) {
      return send(401, { error: "Unauthorized" });
    }

    try {
      if (request.method === "GET" && request.url === "/health") {
        return send(200, { server: "termux", uptime_seconds: Math.round(process.uptime()), node: process.version });
      }

      if (request.method === "POST" && request.url === "/call") {
        const { name, args = {} } = await readJson(request);
        const tool = tools.get(name);
        if (!tool) return send(404, { error: `Tool ${name} not found on Termux agent` });
        return send(200, { result: (await tool.handler(args)) ?? "done" });
      }

      send(404, { error: "Not found" });
    } catch (error) {
      send(500, { error: error.message });
    }
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(config.port, "127.0.0.1", () => resolve(server));
  });
}
