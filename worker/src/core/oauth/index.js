import { redirectUriProblem } from "../config.js";
import { authorize } from "./authorize.js";
import { registerClient } from "./clients.js";
import { grantToken } from "./grant.js";
import { resourceMetadata, serverMetadata } from "./metadata.js";
import { verify } from "./token.js";

export async function handleOAuth(request, env) {
  const { pathname, origin } = new URL(request.url);
  const { method } = request;

  if (pathname.startsWith("/.well-known/oauth-protected-resource")) return resourceMetadata(origin);
  if (pathname === "/.well-known/oauth-authorization-server") return serverMetadata(origin);
  const registers = pathname === "/register" && method === "POST";
  const authorizes = pathname === "/authorize" && (method === "GET" || method === "POST");
  if (registers || authorizes) {
    // A bad ALLOWED_REDIRECT_URIS only affects login, so /mcp and tool calls keep working.
    const problem = redirectUriProblem(env);
    if (problem) return new Response(problem, { status: 500 });
    return registers ? registerClient(request, env) : authorize(request, env);
  }
  if (pathname === "/token" && method === "POST") return grantToken(request, env);
  return null;
}

export async function requireToken(request, env) {
  const [scheme, token] = (request.headers.get("authorization") ?? "").split(" ");
  if (scheme?.toLowerCase() === "bearer" && (await verify(token, "access", env))) return null;

  const { origin } = new URL(request.url);
  return new Response("Unauthorized", {
    status: 401,
    headers: { "www-authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"` }
  });
}
