import { existsSync, readdirSync } from "node:fs";
import { NAME_PATTERN, isPlainObject } from "./validate.js";

// `root` is a directory URL (ending in "/"); tests pass a temporary folder.
export async function loadTools(root = new URL("../tools/", import.meta.url)) {
  const tools = new Map();
  const folders = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of folders) {
    const file = new URL(`${entry.name}/index.js`, root);
    if (!existsSync(file)) continue;
    try {
      const { default: tool } = await import(file.href);
      if (!tool?.name || typeof tool.handler !== "function") throw new Error("missing name or handler");
      if (!NAME_PATTERN.test(tool.name)) {
        throw new Error(`invalid name "${tool.name}" (letters, digits, _ or -, max 64 characters)`);
      }
      if (tool.inputSchema !== undefined && !isPlainObject(tool.inputSchema)) {
        throw new Error("inputSchema must be an object");
      }
      if (tools.has(tool.name)) throw new Error(`name "${tool.name}" is already used by another tool`);
      tools.set(tool.name, tool);
    } catch (error) {
      console.error(`Skipping tool ${entry.name}: ${error.message}`);
    }
  }

  return tools;
}
