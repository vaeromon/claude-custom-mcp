import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { register } from "node:module";
import net from "node:net";
import { test } from "node:test";
import { redirectUriProblem } from "../worker/src/core/config.js";
import { workerUrlProblem } from "../termux/lib/config.js";
import { startServer } from "../termux/lib/server.js";

// The Worker modules import "cloudflare:workers", which only exists on Cloudflare.
// Stub it so the real request handlers can run in Node.
register(
  "data:text/javascript," +
    encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === "cloudflare:workers") {
    return { url: "data:text/javascript,export class DurableObject {}", shortCircuit: true };
  }
  return next(specifier, context);
}`)
);
const { default: worker } = await import("../worker/src/index.js");
const { sign } = await import("../worker/src/core/oauth/token.js");

const MCP_KEY = "m".repeat(40);
const TERMUX_KEY = "t".repeat(40);
const baseEnv = { MCP_KEY, TERMUX_KEY };
const CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---- 4. WORKER_URL must be https ------------------------------------------------

test("workerUrlProblem accepts https and local http only", () => {
  for (const ok of [
    "https://claude-custom-mcp.me.workers.dev",
    "https://claude-custom-mcp.me.workers.dev/",
    "http://localhost:8787",
    "http://127.0.0.1:8787",
    "http://[::1]:8787"
  ]) {
    assert.equal(workerUrlProblem(ok), null, ok);
  }
  for (const bad of [
    "http://example.com",
    "http://localhost.evil.test",
    "ftp://example.com",
    "javascript:alert(1)",
    "https://user:pw@example.com",
    "https://:@example.com",
    "http://localhost@evil.test",
    "not a url",
    "",
    undefined
  ]) {
    assert.ok(workerUrlProblem(bad), String(bad));
  }
});

test("the agent refuses to start with a plain http WORKER_URL", () => {
  const run = (workerUrl) =>
    spawnSync(
      process.execPath,
      ["--input-type=module", "-e", `import { loadConfig } from ${JSON.stringify(new URL("../termux/lib/config.js", import.meta.url).href)}; loadConfig();`],
      { env: { PATH: process.env.PATH, WORKER_URL: workerUrl, TERMUX_KEY }, encoding: "utf8" }
    );
  const bad = run("http://example.com");
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /must start with https/);
  assert.equal(run("https://example.workers.dev").status, 0);
});

// ---- 5. keys are not inherited by child processes -------------------------------

test("loadConfig removes the keys from process.env so child processes do not inherit them", () => {
  const href = JSON.stringify(new URL("../termux/lib/config.js", import.meta.url).href);
  const script = `
    import { loadConfig } from ${href};
    import { execFileSync } from "node:child_process";
    const config = loadConfig();
    const seen = () => [process.env.TERMUX_KEY ?? null, process.env.MCP_KEY ?? null];
    const child = JSON.parse(execFileSync(process.execPath, ["-p", "JSON.stringify([process.env.TERMUX_KEY ?? null, process.env.MCP_KEY ?? null])"], { encoding: "utf8" }));
    console.log(JSON.stringify({ keyLength: config.key.length, parent: seen(), child }));
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { PATH: process.env.PATH, WORKER_URL: "https://example.workers.dev", TERMUX_KEY, MCP_KEY },
    encoding: "utf8"
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { keyLength: 40, parent: [null, null], child: [null, null] });
});

// ---- 6. oversized body gives 413 and closes the connection ----------------------

test("a body over 1 MB gets 413, the connection is closed and the agent keeps working", async () => {
  const key = "k".repeat(32);
  const server = await startServer({ key, port: 0 }, new Map());
  try {
    const port = server.address().port;
    const socket = net.connect(port, "127.0.0.1");
    let received = "";
    socket.on("data", (chunk) => (received += chunk));
    socket.on("error", () => {});
    const closed = new Promise((resolve) => socket.on("close", resolve));
    socket.write(`POST /call HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer ${key}\r\nContent-Length: 50000000\r\n\r\n`);
    const chunk = Buffer.alloc(200_000, "x");
    for (let i = 0; i < 8; i++) socket.write(chunk);
    await Promise.race([closed, sleep(3000)]);

    assert.match(received.split("\r\n")[0], /413/);
    assert.equal(socket.destroyed, true, "server should close the connection");

    const health = await fetch(`http://127.0.0.1:${port}/health`, { headers: { authorization: `Bearer ${key}` } });
    assert.equal(health.status, 200);
  } finally {
    server.close();
  }
});

test("a body just under the limit is still accepted", async () => {
  const key = "k".repeat(32);
  const tools = new Map([["len", { name: "len", handler: async ({ text }) => text.length }]]);
  const server = await startServer({ key, port: 0 }, tools);
  try {
    const body = JSON.stringify({ name: "len", args: { text: "x".repeat(900_000) } });
    const response = await fetch(`http://127.0.0.1:${server.address().port}/call`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}` },
      body
    });
    assert.deepEqual(await response.json(), { result: 900_000 });
  } finally {
    server.close();
  }
});

// ---- 7. malformed /authorize body gives 400 -------------------------------------

async function registerClientId(env = baseEnv) {
  const response = await worker.fetch(
    new Request("https://w.test/register", { method: "POST", body: JSON.stringify({ redirect_uris: [CALLBACK] }) }),
    env
  );
  assert.equal(response.status, 201);
  return (await response.json()).client_id;
}

test("POST /authorize with a malformed body gives 400 instead of throwing", async () => {
  const response = await worker.fetch(
    new Request("https://w.test/authorize", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=x" },
      body: "garbage"
    }),
    baseEnv
  );
  assert.equal(response.status, 400);
});

test("authorize flow still works: login page, then code on the right key", async () => {
  const clientId = await registerClientId();
  const params = {
    client_id: clientId,
    redirect_uri: CALLBACK,
    response_type: "code",
    code_challenge: "challenge",
    code_challenge_method: "S256",
    state: "xyz"
  };

  const page = await worker.fetch(new Request(`https://w.test/authorize?${new URLSearchParams(params)}`), baseEnv);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /name="key"/);

  const post = (key) =>
    worker.fetch(
      new Request("https://w.test/authorize", { method: "POST", body: new URLSearchParams({ ...params, key }) }),
      baseEnv
    );
  const accepted = await post(MCP_KEY);
  assert.equal(accepted.status, 302);
  const location = new URL(accepted.headers.get("location"));
  assert.equal(location.origin + location.pathname, CALLBACK);
  assert.ok(location.searchParams.get("code"));
  assert.equal(location.searchParams.get("state"), "xyz");
});

// ---- 8. ALLOWED_REDIRECT_URIS is validated up front -----------------------------

test("redirectUriProblem", () => {
  assert.equal(redirectUriProblem({}), null);
  assert.equal(redirectUriProblem({ ALLOWED_REDIRECT_URIS: "https://a.test/cb, http://localhost:3000/cb" }), null);
  assert.equal(redirectUriProblem({ ALLOWED_REDIRECT_URIS: "http://127.0.0.1:3000/cb" }), null);
  for (const bad of [
    "not a url",
    "https://a.test/cb, oops",
    "http://evil.test/cb",
    "ftp://a.test/cb",
    "myapp://callback",
    "https://user:pw@a.test/cb",
    "https://:@a.test/cb",
    "http://localhost@evil.test/cb",
    "https://a.test/cb#fragment",
    "https://a.test/cb#"
  ]) {
    assert.match(redirectUriProblem({ ALLOWED_REDIRECT_URIS: bad }), /^ALLOWED_REDIRECT_URIS entry \d /, bad);
  }
  assert.match(redirectUriProblem({ ALLOWED_REDIRECT_URIS: "https://a.test/cb, oops" }), /entry 2 is not a valid URL/);
});

test("redirectUriProblem never repeats the entry, so a mistyped password is not shown", () => {
  for (const secret of ["https://user:hunter2@a.test/cb", "user:hunter2@a.test/cb", "http://hunter2.test/cb"]) {
    assert.doesNotMatch(redirectUriProblem({ ALLOWED_REDIRECT_URIS: secret }), /hunter2/, secret);
  }
});

test("a bad ALLOWED_REDIRECT_URIS breaks login with a clear message but not tool access", async () => {
  const env = { ...baseEnv, ALLOWED_REDIRECT_URIS: "oops" };

  for (const request of [
    new Request("https://w.test/authorize?client_id=x"),
    new Request("https://w.test/register", { method: "POST", body: "{}" })
  ]) {
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 500);
    assert.equal(await response.text(), "ALLOWED_REDIRECT_URIS entry 1 is not a valid URL");
  }

  // Discovery documents stay up.
  const metadata = await worker.fetch(new Request("https://w.test/.well-known/oauth-authorization-server"), env);
  assert.equal(metadata.status, 200);

  // /mcp still answers: a valid token passes and gets a normal JSON-RPC reply.
  const token = await sign("access", {}, 60, env);
  const ping = await worker.fetch(
    new Request("https://w.test/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" })
    }),
    env
  );
  assert.equal(ping.status, 200);
  assert.deepEqual(await ping.json(), { jsonrpc: "2.0", id: 1, result: {} });

  // Without a token it is still the normal 401, not the config error.
  const denied = await worker.fetch(new Request("https://w.test/mcp", { method: "POST", body: "{}" }), env);
  assert.equal(denied.status, 401);
});
