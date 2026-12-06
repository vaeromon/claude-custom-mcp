import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { workerUrlProblem } from "./lib/config.js";

// Usage: npm run setup [-- --url https://your-worker.example.com] [-- --renew]
const args = process.argv.slice(2);
const renew = args.includes("--renew");
const urlIndex = args.indexOf("--url");
const urlArg = urlIndex >= 0 ? args[urlIndex + 1] : undefined;

if (urlIndex >= 0) {
  const problem = workerUrlProblem(urlArg);
  if (problem) {
    console.error(`--url: ${problem}`);
    process.exit(1);
  }
}

const file = new URL(".env", import.meta.url);
const old = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
const generate = () => `mcp-${randomBytes(24).toString("hex")}`;
const key = (value) => (!renew && value && value.length >= 32 ? value : generate());

const workerUrl = urlArg || old.WORKER_URL || "";
const output = [
  `WORKER_URL=${workerUrl}`,
  `TERMUX_KEY=${key(old.TERMUX_KEY)}`,
  `MCP_KEY=${key(old.MCP_KEY)}`,
  `PORT=${old.PORT || "3939"}`,
  ""
].join("\n");

writeFileSync(file, output, { mode: 0o600 });
chmodSync(file, 0o600); // "mode" above only applies to newly created files
console.log(output);

if (!workerUrl) {
  console.log("WORKER_URL is empty. Set it in termux/.env once the Worker is deployed,");
  console.log("or re-run: npm run setup -- --url https://<your-worker-url>\n");
}
console.log("Copy MCP_KEY and TERMUX_KEY into the Worker's secrets (same values).");
