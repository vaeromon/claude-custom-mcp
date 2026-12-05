import assert from "node:assert/strict";
import { test } from "node:test";
import { sign, verify } from "../worker/src/core/oauth/token.js";
import { allowedRedirectUris } from "../worker/src/core/config.js";

const env = { MCP_KEY: "test-key" };

test("signed token verifies", async () => {
  const token = await sign("access", { cid: "x" }, 60, env);
  const data = await verify(token, "access", env);
  assert.equal(data.cid, "x");
});

test("token of another type is rejected", async () => {
  const token = await sign("code", {}, 60, env);
  assert.equal(await verify(token, "access", env), null);
});

test("tampered or foreign-key token is rejected", async () => {
  const token = await sign("access", {}, 60, env);
  assert.equal(await verify(`${token}x`, "access", env), null);
  assert.equal(await verify(token, "access", { MCP_KEY: "other" }), null);
  assert.equal(await verify("garbage", "access", env), null);
  assert.equal(await verify(undefined, "access", env), null);
});

test("expired token is rejected", async () => {
  const token = await sign("access", {}, -1, env);
  assert.equal(await verify(token, "access", env), null);
});

test("redirect URIs default to Claude and can be overridden", () => {
  assert.ok(allowedRedirectUris({}).every((u) => u.startsWith("https://claude.")));
  assert.deepEqual(allowedRedirectUris({ ALLOWED_REDIRECT_URIS: "https://a.test/cb, https://b.test/cb" }), [
    "https://a.test/cb",
    "https://b.test/cb"
  ]);
});
