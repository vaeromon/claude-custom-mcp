import { spawn } from "node:child_process";

export function startTunnel(port, { onUrl, onExit }) {
  let child;
  let stopping = false;

  const run = () => {
    let found = false;
    let buffer = "";
    child = spawn("cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${port}`]);

    const read = (chunk) => {
      if (found) return;
      buffer = (buffer + chunk).slice(-8000);
      const match = buffer.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/);
      if (match) {
        found = true;
        onUrl(match[0]);
      }
    };

    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("error", (error) => console.error(`cloudflared failed to start: ${error.message}`));
    child.on("close", () => {
      onExit();
      if (stopping) return;
      console.log("Tunnel closed, retrying in 10 seconds");
      setTimeout(run, 10000);
    });
  };

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      stopping = true;
      child?.kill();
      process.exit(0);
    });
  }

  run();
}
