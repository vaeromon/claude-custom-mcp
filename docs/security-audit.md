# Security audit and remediation plan

Review of the repository at commit `e6cbc0c`. Findings marked **verified** were
reproduced against the actual code with a throwaway script (nothing in the repo
was changed). Checks that came back clean are listed at the end.

## Summary

| # | Finding | Severity | Verified |
|---|---|---|---|
| 1 | Unauthenticated `/register` hands out tokens signed with `MCP_KEY` (offline brute force) | Medium | yes |
| 2 | Login delay does not limit parallel guesses | Medium | yes |
| 3 | `MAX_CONCURRENT` can be bypassed by tools that ignore `signal` | Medium | yes |
| 4 | `WORKER_URL` accepts `http://`, so `TERMUX_KEY` can be sent in cleartext | Medium | yes |
| 5 | Keys inherited by child processes through `process.env` | Low-Medium | yes |
| 6 | Oversized agent request body returns 500, not 413, and is not cut off | Low | yes |
| 7 | Malformed `POST /authorize` body causes an unhandled exception | Low | yes |
| 8 | `ALLOWED_REDIRECT_URIS` is validated lazily | Low | by reading |
| 9 | `MCP_KEY` stored on the device and both keys printed by `setup` | Low | by reading |
| 10 | No per-token revocation or refresh-token reuse detection | Low | by reading |
| 11 | CI and supply-chain hardening gaps | Low | by reading |

## Findings

### 1. Offline brute force of `MCP_KEY` via `/register` (Medium)

`/register` needs no authentication and returns a `client_id` signed with
`MCP_KEY` (`worker/src/core/oauth/clients.js`). `SECURITY.md` says a short key
can be guessed offline from one observed token, but any visitor can get such a
token for free. With a weak 32-character key (passes the length check) the key
was recovered offline from a word list. Keys made by `npm run setup` are 192-bit
and not at risk; user-chosen keys are.

**Fix:** sign tokens with a separate random secret (for example generated once
and kept in the `Store` Durable Object, or a third Worker secret `SIGNING_KEY`)
so `MCP_KEY` is only ever compared online. Keep "rotate to revoke all tokens" by
rotating that secret. Optionally reject low-entropy `MCP_KEY` values in
`keyProblem`.

### 2. Login delay does not rate limit (Medium)

`authorize.js` waits 1500 ms on a wrong key, but requests run in parallel: 200
wrong guesses finished in about 1.5 s. Already listed as a known limitation.

**Fix:** count failures per client IP (`CF-Connecting-IP`) in the `Store`
Durable Object and return 429 after N failures in a window, or add a Cloudflare
rate limiting rule on `POST /authorize`. Apply the same to `POST /termux/register`.

### 3. Concurrency limit can be bypassed (Medium)

In `termux/lib/server.js`, `running--` runs in a `finally` after `Promise.race`.
When a tool times out the race rejects and the counter drops, but a handler that
ignores `signal` keeps running. With `maxConcurrent=1`, six timed-out calls left
six handlers active at once.

**Fix:** track the handler promise itself and decrement only when it settles
(for example `handlerPromise.finally(() => running--)`), while still answering
the caller at the timeout. Add a regression test with a tool that ignores `signal`.

### 4. `http://` accepted for `WORKER_URL` (Medium)

`termux/lib/config.js` checks `/^https?:\/\//` but the error message says it must
start with `https://`. Over `http://` the agent sends `Authorization: Bearer
TERMUX_KEY` in cleartext.

**Fix:** require `https://`, allowing `http://` only for `localhost`/`127.0.0.1`.
Validate the `--url` argument in `setup.js` the same way.

### 5. Keys inherited by child processes (Low-Medium)

`process.loadEnvFile` puts `TERMUX_KEY` into `process.env`; any command a tool
spawns inherits it (confirmed with a child process).

**Fix:** copy the values into the config object, then `delete process.env.TERMUX_KEY`
(and `MCP_KEY`). Document that tools should pass an explicit `env` when spawning.

### 6. Oversized body returns 500 (Low)

`readJson` throws `Body too large`, which the catch block maps to 500, and the
request is not destroyed. A 1.1 MB body returned 500.

**Fix:** return 413 and destroy the request.

### 7. Unhandled exception on malformed `POST /authorize` (Low)

`await request.formData()` throws a `TypeError` on a bad body.

**Fix:** wrap in `.catch(() => null)` and return 400. Same pattern as `grantToken`.

### 8. Lazy validation of `ALLOWED_REDIRECT_URIS` (Low)

A malformed value only fails when `new URL()` runs during `/authorize`.

**Fix:** validate in `keyProblem` (or a new `configProblem`): each entry must
parse as a URL, and be `https:` unless it is localhost.

### 9. `MCP_KEY` on the device, keys printed by `setup` (Low)

`termux/.env` holds `MCP_KEY` though the agent only needs `TERMUX_KEY`, and
`setup.js` prints both keys on every run.

**Fix:** show `MCP_KEY` once at generation and do not store it on the device
(or store only a note on where it lives). Print keys only on creation or with an
explicit `--show` flag.

### 10. Revocation and refresh-token reuse (Low)

Tokens cannot be revoked one by one, and a stolen refresh token that is used
first silently locks out the real client without any family-wide revocation.

**Fix:** keep a revocation epoch or `jti` deny list in the `Store`; add an RFC 7009
`/revoke` endpoint; on refresh-token reuse, revoke the whole family.

### 11. CI and supply chain (Low)

- GitHub Actions are pinned to tags (`@v4`), not commit SHAs.
- No `.github/dependabot.yml`, CodeQL workflow or secret scanning config.
- CI does not run `npm audit` for `worker/`.

**Fix:** pin actions to SHAs, enable Dependabot for `github-actions` and the
`worker` npm project, add CodeQL, enable secret scanning and push protection.

### Optional hardening

- Restrict registered tunnel hostnames to `*.trycloudflare.com` (configurable),
  and set `redirect: "manual"` on the Worker's `fetch` to the agent.
- Cap the serialized size of tool `inputSchema` and strip long property
  descriptions from device-registered tools (prompt-injection surface).
- Add `cache-control: no-store` to `/register` responses.

## Remediation plan

| Phase | Items | Notes |
|---|---|---|
| 1 (small, low risk) | 4, 5, 6, 7, 8 | Config and error handling; one PR with tests |
| 2 | 3 | Agent concurrency fix and regression test |
| 3 | 1, 2 | Needs a signing-key design decision and a Durable Object counter; may require users to reconnect once |
| 4 | 9, 10, 11 | Operational hardening and CI |

Each phase should add or extend tests under `test/` and update `SECURITY.md`
(remove the corresponding "Known limitations" entries once fixed).

## Checked and clean

- `npm audit` for `worker/`: 0 vulnerabilities.
- Test suite: 24 of 24 passing.
- No secrets, private keys or tokens found in tracked files; `.env` and
  `.dev.vars` are in `.gitignore`.
- Constant-time comparison is used for `MCP_KEY`, `TERMUX_KEY` and signatures.
- OAuth: PKCE `S256` required, exact redirect URI matching, authorization codes
  and refresh tokens are single-use, login page escapes output and sets CSP,
  `X-Frame-Options` and `no-store`.
- Device-registered tool definitions are sanitized and can never shadow Worker tools.
- Workflow permissions are `contents: read` and the trigger is `pull_request`
  (not `pull_request_target`).

Scope note: only the files in this repository were reviewed. Review history
before the checked-out commit was not scanned for secrets (shallow clone).
