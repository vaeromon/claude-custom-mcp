import { safeEqual } from "../auth.js";
import { allowedRedirectUris } from "../config.js";
import { loginPage } from "./page.js";
import { sign, verify } from "./token.js";

const FIELDS = ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state"];

export async function authorize(request, env) {
  const isPost = request.method === "POST";
  const source = isPost ? await request.formData().catch(() => null) : new URL(request.url).searchParams;
  if (!source) return new Response("Invalid authorization request", { status: 400 });
  const params = Object.fromEntries(FIELDS.map((f) => [f, String(source.get(f) ?? "")]));

  const client = await verify(params.client_id, "client", env);
  const valid =
    client?.uris.includes(params.redirect_uri) &&
    params.response_type === "code" &&
    params.code_challenge &&
    params.code_challenge_method === "S256";
  if (!valid) return new Response("Invalid authorization request", { status: 400 });

  const target = new URL(params.redirect_uri);
  const origins = [...new Set(allowedRedirectUris(env).map((u) => new URL(u).origin))];
  if (!isPost) return loginPage(params, { host: target.host, origins, env });

  if (!safeEqual(String(source.get("key") ?? "").trim(), env.MCP_KEY)) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return loginPage(params, { host: target.host, origins, env }, "Wrong key", 401);
  }

  const code = await sign(
    "code",
    { cid: params.client_id, uri: params.redirect_uri, challenge: params.code_challenge },
    300,
    env
  );
  target.searchParams.set("code", code);
  if (params.state) target.searchParams.set("state", params.state);
  return Response.redirect(target.href, 302);
}
