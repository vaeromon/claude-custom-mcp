import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { keyProblem } from "../worker/src/core/config.js";
import { formatResult, parseRegistration, sanitizeTools } from "../worker/src/core/tools.js";
import { checkArgs } from "../worker/src/core/validate.js";

const strong = "a".repeat(32);

test("validate.js is identical in worker and termux", () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.equal(read("../worker/src/core/validate.js"), read("../termux/lib/validate.js"));
});

test("checkArgs", () => {
  const schema = { type: "object", properties: { text: { type: "string" }, n: { type: ["integer", "null"] } }, required: ["text"] };
  assert.equal(checkArgs(schema, { text: "x" }), null);
  assert.equal(checkArgs(schema, { text: "x", n: null }), null);
  assert.match(checkArgs(schema, {}), /missing required argument "text"/);
  assert.match(checkArgs(schema, { text: 1 }), /must be string/);
  assert.match(checkArgs(schema, { text: "x", n: 1.5 }), /must be integer or null/);
  assert.match(checkArgs(schema, null), /must be an object/);
  assert.match(checkArgs(schema, []), /must be an object/);
  assert.match(checkArgs({ required: ["toString"] }, {}), /missing required/);
  assert.equal(checkArgs(undefined, {}), null);
});

test("sanitizeTools drops bad entries instead of failing", () => {
  const { tools, rejected } = sanitizeTools([
    null,
    "str",
    { name: "bad name!" },
    { name: "ok", description: "d", inputSchema: "oops" },
    { name: "ok" },
    { name: "fine", inputSchema: { type: "object", properties: { a: { type: "string" } } } }
  ]);
  assert.deepEqual(tools.map((t) => t.name), ["ok", "fine"]);
  assert.deepEqual(tools[0].inputSchema, { type: "object", properties: {} });
  assert.equal(rejected.length, 4);
  assert.deepEqual(sanitizeTools("nope"), { tools: [], rejected: [] });
});

test("sanitizeTools enforces a limit", () => {
  const many = Array.from({ length: 5 }, (_, i) => ({ name: `t${i}` }));
  const { tools, rejected } = sanitizeTools(many, 3);
  assert.equal(tools.length, 3);
  assert.equal(rejected.length, 2);
});

test("formatResult handles empty values and truncates", () => {
  assert.equal(formatResult(undefined, false, 100).content[0].text, "done");
  assert.equal(formatResult({ a: 1 }, false, 100).content[0].text, '{\n  "a": 1\n}');
  const long = formatResult("x".repeat(50), false, 10);
  assert.match(long.content[0].text, /truncated 40 characters/);
  assert.equal(formatResult("e", true, 10).isError, true);
});

test("parseRegistration accepts https and rejects the rest", () => {
  const ok = parseRegistration(JSON.stringify({ url: "https://a.trycloudflare.com/", tools: [{ name: "x" }, null] }), {});
  assert.equal(ok.status, 200);
  assert.equal(ok.url, "https://a.trycloudflare.com");
  assert.equal(ok.tools.length, 1);
  assert.equal(ok.rejected.length, 1);

  const bad = (body, env = {}) => parseRegistration(typeof body === "string" ? body : JSON.stringify(body), env).status;
  assert.equal(bad({ url: "http://169.254.169.254" }), 400);
  assert.equal(bad({ url: "http://localhost:3939" }, { ALLOW_INSECURE_TUNNEL: "true" }), 200);
  assert.equal(bad({ url: "https://user:pw@a.example" }), 400);
  assert.equal(bad({ url: "javascript:alert(1)" }), 400);
  assert.equal(bad({}), 400);
  assert.equal(bad("{nope"), 400);
  assert.equal(bad(" ".repeat(1_000_001)), 413);
});

test("keyProblem requires long, distinct keys", () => {
  assert.equal(keyProblem({ MCP_KEY: strong, TERMUX_KEY: "b".repeat(32) }), null);
  assert.match(keyProblem({ TERMUX_KEY: strong }), /MCP_KEY secret is not set/);
  assert.match(keyProblem({ MCP_KEY: "short", TERMUX_KEY: strong }), /at least 32/);
  assert.match(keyProblem({ MCP_KEY: strong, TERMUX_KEY: strong }), /different/);
});
