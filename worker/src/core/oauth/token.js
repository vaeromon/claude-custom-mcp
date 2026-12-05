import { safeEqual } from "../auth.js";

const encoder = new TextEncoder();

const toBase64Url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromBase64Url = (value) =>
  Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function hmac(data, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64Url(await crypto.subtle.sign("HMAC", key, encoder.encode(data)));
}

export async function sha256(value) {
  return toBase64Url(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

export async function sign(type, payload, ttl, env) {
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const body = toBase64Url(encoder.encode(JSON.stringify({ ...payload, type, exp, jti: crypto.randomUUID() })));
  return `${body}.${await hmac(body, env.MCP_KEY)}`;
}

export async function verify(token, type, env) {
  const [body, signature] = String(token ?? "").split(".");
  if (!body || !signature || !safeEqual(signature, await hmac(body, env.MCP_KEY))) return null;
  const data = JSON.parse(new TextDecoder().decode(fromBase64Url(body)));
  return data.type === type && data.exp > Date.now() / 1000 ? data : null;
}
