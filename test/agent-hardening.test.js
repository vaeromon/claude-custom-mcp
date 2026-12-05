import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, before, test } from "node:test";
import { loadTools } from "../termux/lib/loader.js";
import { startServer } from "../termux/lib/server.js";

const key = "k".repeat(32);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let aborted = false;

const tools = new Map(
  [
    { name: "big", handler: async () => ({ n: 1n }) },
    { name: "loop", handler: async () => { const o = {}; o.self = o; return o; } },
    { name: "boom", handler: async () => { throw new Error("kaboom"); } },
    {
      name: "slow",
      handler: async (_a, { signal }) => {
        await new Promise((resolve) => {
          signal.addEventListener("abort", () => { aborted = true; resolve(); });
          setTimeout(resolve, 3000);
        });
        return "late";
      }
    },
    { name: "typed", inputSchema: { type: "object", properties: { n: { type: "number" } }, required: ["n"] }, handler: async ({ n }) => n * 2 }
  ].map((t) => [t.name, t])
);

let server;
let base;
before(async () => {
  server = await startServer({ key, port: 0, toolTimeoutMs: 200, maxConcurrent: 1 }, tools);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = (name, args, init = {}) =>
  fetch(`${base}/call`, { method: "POST", headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ name, args }), ...init });
const alive = async () => (await fetch(`${base}/health`, { headers: { authorization: `Bearer ${key}` } })).status === 200;

test("results that cannot be serialized give 500 and do not kill the agent", async () => {
  for (const name of ["big", "loop"]) {
    assert.equal((await call(name, {})).status, 500);
    assert.ok(await alive());
  }
});

test("a throwing tool gives 500 with its message", async () => {
  const response = await call("boom", {});
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: "kaboom" });
});

test("slow tools are stopped after the timeout and told to abort", async () => {
  aborted = false;
  const response = await call("slow", {});
  assert.equal(response.status, 500);
  assert.match((await response.json()).error, /timed out after 200 ms/);
  assert.equal(aborted, true);
});

test("invalid arguments give 400 before the tool runs", async () => {
  assert.equal((await call("typed", {})).status, 400);
  assert.equal((await call("typed", { n: "x" })).status, 400);
  assert.equal((await call("typed", null)).status, 400);
  assert.deepEqual(await (await call("typed", { n: 2 })).json(), { result: 4 });
});

test("calls beyond maxConcurrent get 429", async () => {
  const first = call("slow", {});
  await sleep(50);
  assert.equal((await call("typed", { n: 1 })).status, 429);
  await first;
  assert.equal((await call("typed", { n: 1 })).status, 200);
});

test("malformed JSON gives 400", async () => {
  const response = await fetch(`${base}/call`, { method: "POST", headers: { authorization: `Bearer ${key}` }, body: "{nope" });
  assert.equal(response.status, 400);
});

test("loader skips invalid names, duplicates and bad schemas", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tools-"));
  const add = (folder, source) => {
    mkdirSync(join(dir, folder));
    writeFileSync(join(dir, folder, "index.js"), source);
  };
  add("a_one", 'export default { name: "same", handler() { return "a"; } };');
  add("b_two", 'export default { name: "same", handler() { return "b"; } };');
  add("c_bad", 'export default { name: "bad name!", handler() {} };');
  add("d_schema", 'export default { name: "s", inputSchema: "x", handler() {} };');
  add("e_good", 'export default { name: "good-1", handler() {} };');
  add("_ignored", 'export default { name: "ignored", handler() {} };');

  const originalError = console.error;
  console.error = () => {};
  const loaded = await loadTools(pathToFileURL(`${dir}/`));
  console.error = originalError;

  assert.deepEqual([...loaded.keys()], ["same", "good-1"]);
  assert.equal(await loaded.get("same").handler(), "a");
});
