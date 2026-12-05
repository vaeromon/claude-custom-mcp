import { fileURLToPath } from "node:url";

export function loadConfig() {
  try {
    process.loadEnvFile(fileURLToPath(new URL("../.env", import.meta.url)));
  } catch {}

  const { WORKER_URL, TERMUX_KEY, PORT = "3939", TOOL_TIMEOUT_MS, MAX_CONCURRENT } = process.env;
  if (!WORKER_URL || !TERMUX_KEY) {
    console.error("WORKER_URL and TERMUX_KEY must be set in termux/.env (run: npm run setup)");
    process.exit(1);
  }
  if (!/^https?:\/\//.test(WORKER_URL)) {
    console.error("WORKER_URL must start with https:// (for example https://claude-custom-mcp.<you>.workers.dev)");
    process.exit(1);
  }

  if (TERMUX_KEY.length < 32) {
    console.error("TERMUX_KEY must be at least 32 characters (run: npm run setup -- --renew)");
    process.exit(1);
  }

  return {
    workerUrl: WORKER_URL.replace(/\/$/, ""),
    key: TERMUX_KEY,
    port: Number(PORT),
    toolTimeoutMs: Number(TOOL_TIMEOUT_MS) || 14000,
    maxConcurrent: Number(MAX_CONCURRENT) || 4
  };
}
