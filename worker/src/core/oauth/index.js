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
  if (pathname === "/register" && method === "POST") return registerClient(request, env);
  if (pathname === "/authorize" && (method === "GET" || method === "POST")) return authorize(request, env);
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
