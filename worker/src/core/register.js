import { safeEqual } from "./auth.js";
import { parseRegistration } from "./tools.js";
import { getStore } from "./store.js";

export async function handleRegister(request, env) {
  const header = request.headers.get("authorization") ?? "";
  if (!safeEqual(header, `Bearer ${env.TERMUX_KEY}`)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const parsed = parseRegistration(await request.text(), env);
  if (parsed.status !== 200) return new Response(parsed.error, { status: parsed.status });

  await getStore(env).write({ url: parsed.url, tools: parsed.tools, updatedAt: Date.now() });
  return Response.json({ ok: true, tools: parsed.tools.length, rejected: parsed.rejected });
}
