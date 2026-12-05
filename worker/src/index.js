import { handleMcp } from "./core/mcp.js";
import { handleOAuth, requireToken } from "./core/oauth/index.js";
import { handleRegister } from "./core/register.js";

export { Store } from "./core/store.js";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (!env.MCP_KEY || !env.TERMUX_KEY) {
      return new Response("MCP_KEY / TERMUX_KEY secrets are not set", { status: 500 });
    }

    if (pathname === "/termux/register" && request.method === "POST") {
      return handleRegister(request, env);
    }

    if (pathname === "/mcp") {
      return (await requireToken(request, env)) ?? handleMcp(request, env);
    }

    return (await handleOAuth(request, env)) ?? new Response("Not found", { status: 404 });
  }
};
