import { loadConfig } from "./lib/config.js";
import { loadTools } from "./lib/loader.js";
import { startServer } from "./lib/server.js";
import { startTunnel } from "./lib/tunnel.js";
import { createRegistrar } from "./lib/register.js";

const config = loadConfig();
const tools = await loadTools();
await startServer(config, tools);
console.log(`Local server listening on port ${config.port}, tools loaded: ${tools.size}`);

const registrar = createRegistrar(config, tools);

startTunnel(config.port, {
  onUrl(url) {
    console.log(`Tunnel: ${url}`);
    registrar.start(url);
  },
  onExit() {
    registrar.stop();
  }
});
