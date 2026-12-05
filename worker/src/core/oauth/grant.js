import { getStore } from "../store.js";
import { sha256, sign, verify } from "./token.js";

const ACCESS_TTL = 60 * 60;
const REFRESH_TTL = 60 * 60 * 24 * 30;

const reject = (error) => Response.json({ error }, { status: 400, headers: { "cache-control": "no-store" } });

async function issue(clientId, env) {
  return Response.json(
    {
      access_token: await sign("access", {}, ACCESS_TTL, env),
      refresh_token: await sign("refresh", { cid: clientId }, REFRESH_TTL, env),
      token_type: "Bearer",
      expires_in: ACCESS_TTL
    },
    { headers: { "cache-control": "no-store" } }
  );
}

export async function grantToken(request, env) {
  const form = await request.formData().catch(() => null);
  if (!form) return reject("invalid_request");

  const type = form.get("grant_type");
  const clientId = form.get("client_id");

  if (type === "authorization_code") {
    const code = await verify(form.get("code"), "code", env);
    const ok =
      code &&
      code.cid === clientId &&
      code.uri === form.get("redirect_uri") &&
      code.challenge === (await sha256(String(form.get("code_verifier") ?? "")));
    if (!ok || !(await getStore(env).consume(code.jti, code.exp))) return reject("invalid_grant");
    return issue(clientId, env);
  }

  if (type === "refresh_token") {
    const refresh = await verify(form.get("refresh_token"), "refresh", env);
    if (!refresh || refresh.cid !== clientId || !(await getStore(env).consume(refresh.jti, refresh.exp))) {
      return reject("invalid_grant");
    }
    return issue(clientId, env);
  }

  return reject("unsupported_grant_type");
}
