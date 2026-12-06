# Writing tools

A tool is a folder with an `index.js` that default-exports one object.

```js
export default {
  name: "word_count",                       // letters, digits, _ or -, max 64
  description: "Count words in a text",     // tells Claude when to use it
  inputSchema: {                            // JSON Schema, type must be "object"
    type: "object",
    properties: { text: { type: "string" } },
    required: ["text"]
  },
  async handler({ text }, { signal }) {     // return a string or JSON-serializable value
    return { words: text.trim().split(/\s+/).length };
  }
};
```

## Where it runs

| | Termux tool | Worker tool |
|---|---|---|
| Folder | `termux/tools/<name>/` | `worker/src/tools/<name>/` |
| Runs on | your device (Node.js) | Cloudflare Workers |
| Can touch | files, shell, Termux:API | Worker bindings, `fetch` |
| Handler signature | `handler(args, { signal })` | `handler(args, { env })` |
| Apply change | restart the agent | commit and push (redeploys) |

Folders starting with `_` are ignored. After adding a tool, Claude may need the
connector to be disconnected and reconnected, and a new chat, before the tool
list refreshes.

## Rules the framework enforces

- **Names** must match `[A-Za-z0-9_-]{1,64}`. Tools with other names are skipped
  and a message is printed (agent) or logged (Worker).
- **Duplicates:** the first tool with a name wins and later ones are skipped. A
  Worker tool beats a Termux tool with the same name, and a device can never
  replace a Worker tool.
- **Arguments** are checked before your handler runs: they must be an object,
  `required` keys must be present and top-level `type`s must match. Anything
  deeper (formats, ranges, paths) is up to your handler.
- **Results:** return a string or JSON-serializable data. `undefined` becomes
  "done". Values that cannot be serialized (BigInt, circular objects) give a tool
  error. Output longer than `MAX_RESULT_CHARS` is cut.
- **Errors:** throw an `Error`; its message is returned to the model as a tool
  error. Do not put secrets in error messages.

## Time limits and cancellation

The agent stops a Termux tool after `TOOL_TIMEOUT_MS` (default 14 s) and the
Worker gives up after its own `TOOL_TIMEOUT_MS` (default 15 s). When that happens,
or when the caller disconnects, `signal` is aborted. Pass it to anything that
supports it so work really stops, and keep side effects safe to repeat, because
Claude may retry:

```js
async handler({ url }, { signal }) {
  const response = await fetch(url, { signal });
  return await response.text();
}
```

Commands your tool spawns inherit the agent's environment, which no longer holds
`TERMUX_KEY` or `MCP_KEY`. Still pass only what the command needs (for example
`spawn(cmd, args, { env: { PATH: process.env.PATH } })`) and never build a shell
command by joining untrusted strings; use `execFile`/`spawn` with an argument array.

Long-running work does not fit this model. Start it in the background and return
a job id, then add a second tool to check on it.
