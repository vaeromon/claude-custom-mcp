# Writing tools

A tool is a folder with an `index.js` that default-exports one object.

```js
export default {
  name: "word_count",                       // unique; letters, digits, _ or -
  description: "Count words in a text",     // tells Claude when to use it
  inputSchema: {                            // JSON Schema for arguments
    type: "object",
    properties: { text: { type: "string" } },
    required: ["text"]
  },
  async handler({ text }) {                 // return a string or JSON-serializable value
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
| Handler signature | `handler(args)` | `handler(args, { env })` |
| Apply change | restart the agent | commit and push (redeploys) |

Folders starting with `_` are ignored. If a Worker tool and a Termux tool share a
name, the Worker tool wins.

After adding a tool, Claude may need the connector to be disconnected and
reconnected, and a new chat, before the tool list refreshes.

## Errors

Throw an `Error`; its message is returned to the model as a tool error.
Calls to Termux time out after `TOOL_TIMEOUT_MS` (default 15 seconds).
