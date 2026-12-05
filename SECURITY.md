# Security

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private vulnerability reporting
(Security tab > Report a vulnerability) on this repository.

## What this project exposes

Tools you add to `termux/tools/` run **commands on your own device** on behalf of
an AI client. Treat every tool as remote code execution that only you should be
able to trigger.

- `MCP_KEY` is the only credential that grants access to your tools. Anyone who
  has it can authorize a client. Use the generated value (192 bits), never a
  short or reused password.
- `TERMUX_KEY` lets a device register a tunnel URL with your Worker. Anyone who
  has it can point your Worker at a server they control.
- Never commit `.env` or `.dev.vars`. Both are in `.gitignore`.
- Restrict `ALLOWED_REDIRECT_URIS` to the clients you actually use.
- Do not write tools that run arbitrary shell input from the model without
  thinking about what a prompt injection could make them do. Prefer narrow tools
  (read one folder, send one kind of notification) over a general `run_command`.
- If a key leaks: `npm run setup -- --renew`, update both Worker secrets,
  restart the agent and reconnect the client. Renewing `MCP_KEY` revokes every
  issued token.
