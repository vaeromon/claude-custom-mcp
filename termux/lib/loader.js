import { existsSync, readdirSync } from "node:fs";

export async function loadTools() {
  const root = new URL("../tools/", import.meta.url);
  const tools = new Map();

  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith("_")) continue;
    const file = new URL(`${entry.name}/index.js`, root);
    if (!existsSync(file)) continue;
    try {
      const { default: tool } = await import(file.href);
      if (!tool?.name || typeof tool.handler !== "function") throw new Error("missing name or handler");
      tools.set(tool.name, tool);
    } catch (error) {
      console.error(`Skipping tool ${entry.name}: ${error.message}`);
    }
  }

  return tools;
}
