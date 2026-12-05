import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const root = new URL("../src/tools/", import.meta.url);
const names = readdirSync(root, { withFileTypes: true })
  .filter((e) => e.isDirectory() && !e.name.startsWith("_") && existsSync(new URL(`${e.name}/index.js`, root)))
  .map((e) => e.name)
  .sort();

const output = [
  ...names.map((n, i) => `import t${i} from "./${n}/index.js";`),
  "",
  `export default [${names.map((_, i) => `t${i}`).join(", ")}];`,
  ""
].join("\n");

const target = new URL("index.js", root);
if (!existsSync(target) || readFileSync(target, "utf8") !== output) writeFileSync(target, output);
console.log(`tools: ${names.join(", ")}`);
