import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { loadTools } from "../termux/lib/loader.js";
import { startServer } from "../termux/lib/server.js";

const key = "test-termux-key";
let server;
let base;

before(async () => {
  const tools = await loadTools();
  server = await startServer({ key, port: 0 }, tools);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = (path, init = {}, token = key) =>
  fetch(base + path, { ...init, headers: { authorization: `Bearer ${token}` } });

test("loader skips folders starting with _", async () => {
  const tools = await loadTools();
  assert.ok(tools.has("echo"));
  assert.ok(![...tools.keys()].some((n) => n.startsWith("_")));
});

test("requests without the right key are rejected", async () => {
  assert.equal((await call("/health", {}, "wrong")).status, 401);
  assert.equal((await fetch(`${base}/health`)).status, 401);
});

test("health works", async () => {
  const body = await (await call("/health")).json();
  assert.equal(body.server, "termux");
});

test("tool call returns the handler result", async () => {
  const response = await call("/call", { method: "POST", body: JSON.stringify({ name: "echo", args: { text: "hi" } }) });
  assert.deepEqual(await response.json(), { result: { result: "hi" } });
});

test("unknown tool gives 404", async () => {
  const response = await call("/call", { method: "POST", body: JSON.stringify({ name: "nope" }) });
  assert.equal(response.status, 404);
});
