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

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Returns a problem description when ALLOWED_REDIRECT_URIS holds an unusable entry, else null.
// Checked up front so a typo fails clearly instead of breaking every login with an error 500.
// The message names the entry by position and never repeats its value: anyone can see this
// message, and an entry with a mistyped password in it would otherwise be shown to them.
export function redirectUriProblem(env) {
  const uris = allowedRedirectUris(env);
  for (const [index, uri] of uris.entries()) {
    const entry = `ALLOWED_REDIRECT_URIS entry ${index + 1}`;
    let url;
    try {
      url = new URL(uri);
    } catch {
      return `${entry} is not a valid URL`;
    }
    if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname))) {
      return `${entry} must use https:// (http:// only for localhost)`;
    }
    // Look at the raw text too: the parsed fields are empty for "https://:@host" and "https://host/cb#".
    if (/^[^/]*\/\/[^/?#]*@/.test(uri) || uri.includes("#")) {
      return `${entry} must not contain credentials or a #fragment`;
    }
  }
  return null;
}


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
