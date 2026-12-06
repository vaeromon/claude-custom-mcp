# Security

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private vulnerability reporting
(Security tab > Report a vulnerability) on this repository.

## What this project exposes

Tools you add to `termux/tools/` run **commands on your own device** on behalf of
an AI client. Treat every tool as remote code execution that only you should be
able to trigger.

### Trust model

- Whoever holds a valid access token can call **every** tool. There are no
  per-tool scopes, sandbox or audit log. Tools run with the full privileges of
  the user running the agent (in Termux that includes shared storage if you ran
  `termux-setup-storage`). Run the agent as a limited user where you can.
- `MCP_KEY` is the credential that grants access. It also signs tokens, so a
  short key can be guessed offline from a single observed token. The Worker
  refuses to run with a key shorter than 32 characters; use the generated value.
- `TERMUX_KEY` lets a device register with your Worker. Whoever has it can
  point your Worker at a server they control, receive every tool call and its
  arguments, and publish tool names and **descriptions that Claude will read and
  may follow** (prompt injection). Protect it like `MCP_KEY`.
- The Worker accepts tunnel URLs over `https://` only. `ALLOW_INSECURE_TUNNEL=true`
  is for local development and must not be set in production.
- Tool descriptions and tool output are text the model reads. Do not return
  untrusted content (web pages, messages, file contents from others) from a tool
  without expecting it to try to steer the model.

### Operating tips

- Never commit `.env` or `.dev.vars`. Both are in `.gitignore`.
- Restrict `ALLOWED_REDIRECT_URIS` to the clients you actually use. Each entry
  must be an `https://` URL (`http://` only for localhost) without credentials or
  a `#fragment`; otherwise `/authorize` and `/register` return an error that names
  the entry by position (never its value), and tool calls keep working.
- `WORKER_URL` must be `https://` (`http://` only for localhost). The agent sends
  `TERMUX_KEY` to it and refuses to start otherwise.
- After startup the agent removes `TERMUX_KEY` and `MCP_KEY` from its environment,
  so commands a tool spawns do not inherit them. A tool can still read
  `termux/.env` from disk, so keep that file's permissions at `600` and do not
  give tools access to it.
- Write narrow tools (read one folder, send one kind of notification) instead of
  a general `run_command`, and validate every argument you use: the framework only
  checks `required` and top-level `type`.
- If a key leaks: `npm run setup -- --renew`, update both Worker secrets,
  restart the agent and reconnect the client. Renewing `MCP_KEY` revokes every
  issued token.

### Built-in limits

The agent stops a tool after `TOOL_TIMEOUT_MS`, signals it to abort, allows
`MAX_CONCURRENT` calls at once, and the Worker cuts results at `MAX_RESULT_CHARS`.
A tool that blocks the event loop (a synchronous infinite loop) cannot be
stopped; run risky work in a child process.

### Known limitations

- Tokens cannot be revoked one by one; rotate `MCP_KEY` to revoke all.
- Refresh tokens are single-use with no grace period: if a response is lost the
  client must be reconnected.
- The OAuth `resource` parameter is accepted but not enforced, and no CORS
  headers are sent, so browser-based MCP clients that call the Worker directly
  will not work. Claude connects server-side and is unaffected.
- Login attempts are only slowed down, not rate limited. Add a Cloudflare rate
  limiting rule on `/authorize` if the Worker is public.
