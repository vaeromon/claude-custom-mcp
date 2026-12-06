import { fileURLToPath } from "node:url";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// The agent sends TERMUX_KEY to this URL, so it must be https. Plain http is only
// accepted for a Worker running on the same machine (npm run dev).
// Returns a problem description, or null when the URL is fine.
export function workerUrlProblem(value) {
  const raw = String(value ?? "").trim();
  let url;
  try {
    url = new URL(raw);
  } catch {
    return "WORKER_URL is not a valid URL (for example https://claude-custom-mcp.<you>.workers.dev)";
  }
  const secure = url.protocol === "https:" || (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname));
  if (!secure) return "WORKER_URL must start with https:// (http:// is only allowed for localhost)";
  // Raw text as well: the parsed fields are empty for "https://:@host".
  if (/^[^/]*\/\/[^/?#]*@/.test(raw)) return "WORKER_URL must not contain a username or password";
  return null;
}

export function loadConfig() {
  try {
    process.loadEnvFile(fileURLToPath(new URL("../.env", import.meta.url)));
  } catch {}

  const { WORKER_URL, TERMUX_KEY, PORT = "3939", TOOL_TIMEOUT_MS, MAX_CONCURRENT } = process.env;
  if (!WORKER_URL || !TERMUX_KEY) {
    console.error("WORKER_URL and TERMUX_KEY must be set in termux/.env (run: npm run setup)");
    process.exit(1);
  }
  const urlProblem = workerUrlProblem(WORKER_URL);
  if (urlProblem) {
    console.error(urlProblem);
    process.exit(1);
  }

  if (TERMUX_KEY.length < 32) {
    console.error("TERMUX_KEY must be at least 32 characters (run: npm run setup -- --renew)");
    process.exit(1);
  }

  // Tools run in this process and may spawn commands that inherit process.env.
  // The agent keeps the key in its config object, so remove it (and MCP_KEY, which
  // the agent never needs) from the environment.
  delete process.env.TERMUX_KEY;
  delete process.env.MCP_KEY;

  return {
    workerUrl: WORKER_URL.replace(/\/$/, ""),
    key: TERMUX_KEY,
    port: Number(PORT),
    toolTimeoutMs: Number(TOOL_TIMEOUT_MS) || 14000,
    maxConcurrent: Number(MAX_CONCURRENT) || 4
  };
}
