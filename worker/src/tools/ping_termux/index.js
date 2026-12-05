import { readTermux, requestTermux } from "../../core/termux.js";

export default {
  name: "ping_termux",
  description: "Check whether the Termux agent is reachable through the tunnel",
  inputSchema: { type: "object", properties: {} },
  async handler(_args, { env }) {
    const data = await readTermux(env);
    const lastRegistered = data ? new Date(data.updatedAt).toISOString() : null;
    const started = Date.now();
    try {
      const health = await requestTermux(env, "/health");
      return { status: "up", latency_ms: Date.now() - started, last_registered: lastRegistered, ...health };
    } catch (error) {
      return { status: "down", reason: error.message, last_registered: lastRegistered };
    }
  }
};
