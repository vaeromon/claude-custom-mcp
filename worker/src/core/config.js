const DEFAULT_REDIRECT_URIS = [
  "https://claude.ai/api/mcp/auth_callback",
  "https://claude.com/api/mcp/auth_callback"
];

export const serverName = (env) => env.SERVER_NAME || "claude-custom-mcp";

export const toolTimeout = (env) => Number(env.TOOL_TIMEOUT_MS) || 15000;

// Comma or whitespace separated list. Falls back to the official Claude callbacks.
export function allowedRedirectUris(env) {
  const list = String(env.ALLOWED_REDIRECT_URIS ?? "")
    .split(/[\s,]+/)
    .filter(Boolean);
  return list.length ? list : DEFAULT_REDIRECT_URIS;
}

export const maxResultChars = (env) => Number(env.MAX_RESULT_CHARS) || 100000;

export const MIN_KEY_LENGTH = 32;

// Returns a problem description when the secrets are missing or weak, else null.
// MCP_KEY also signs tokens, so a short key can be guessed offline from one token.
export function keyProblem(env) {
  for (const name of ["MCP_KEY", "TERMUX_KEY"]) {
    const value = env[name];
    if (!value) return `${name} secret is not set`;
    if (String(value).length < MIN_KEY_LENGTH) {
      return `${name} must be at least ${MIN_KEY_LENGTH} characters (generate with: npm run setup)`;
    }
  }
  if (env.MCP_KEY === env.TERMUX_KEY) return "MCP_KEY and TERMUX_KEY must be different";
  return null;
}
