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
