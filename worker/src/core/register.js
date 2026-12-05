import { safeEqual } from "./auth.js";
import { getStore } from "./store.js";

export async function handleRegister(request, env) {
  const header = request.headers.get("authorization") ?? "";
  if (!safeEqual(header, `Bearer ${env.TERMUX_KEY}`)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body?.url || !/^https?:\/\//.test(body.url)) {
    return new Response("invalid url", { status: 400 });
  }

  await getStore(env).write({
    url: body.url.replace(/\/$/, ""),
    tools: Array.isArray(body.tools) ? body.tools : [],
    updatedAt: Date.now()
  });

  return Response.json({ ok: true });
}
