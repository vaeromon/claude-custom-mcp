import { keyProblem } from "./core/config.js";
import { handleMcp } from "./core/mcp.js";
import { handleOAuth, requireToken } from "./core/oauth/index.js";
import { handleRegister } from "./core/register.js";

export { Store } from "./core/store.js";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    const problem = keyProblem(env);
    if (problem) return new Response(problem, { status: 500 });

    if (pathname === "/termux/register" && request.method === "POST") {
      return handleRegister(request, env);
    }

    if (pathname === "/mcp") {
      return (await requireToken(request, env)) ?? handleMcp(request, env);
    }

    return (await handleOAuth(request, env)) ?? new Response("Not found", { status: 404 });
  }
};
