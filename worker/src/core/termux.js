import { toolTimeout } from "./config.js";
import { getStore } from "./store.js";

export async function readTermux(env) {
  return getStore(env).read();
}

export async function requestTermux(env, path, init = {}) {
  const data = await readTermux(env);
  if (!data) throw new Error("The Termux agent has not registered a tunnel URL yet");

  const limit = toolTimeout(env);
  let response;
  try {
    response = await fetch(`${data.url}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${env.TERMUX_KEY}`
      },
      signal: AbortSignal.timeout(limit)
    });
  } catch (error) {
    if (error.name === "TimeoutError") throw new Error(`Termux agent did not answer within ${limit} ms`);
    throw error;
  }

  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.error ?? `Termux agent replied with HTTP ${response.status}`);
  }
  return body;
}
