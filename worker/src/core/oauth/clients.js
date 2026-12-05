import { allowedRedirectUris } from "../config.js";
import { sign } from "./token.js";

export async function registerClient(request, env) {
  const body = await request.json().catch(() => null);
  const uris = body?.redirect_uris;
  const allowed = allowedRedirectUris(env);
  if (!Array.isArray(uris) || !uris.length || !uris.every((u) => allowed.includes(u))) {
    return Response.json({ error: "invalid_redirect_uri" }, { status: 400 });
  }

  const clientId = await sign("client", { uris }, 60 * 60 * 24 * 365, env);
  return Response.json(
    {
      client_id: clientId,
      redirect_uris: uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none"
    },
    { status: 201 }
  );
}
