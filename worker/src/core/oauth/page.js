import { serverName } from "../config.js";

const escape = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function loginPage(params, { host, origins, env }, error = "", status = 200) {
  const title = serverName(env);
  const hidden = Object.entries(params)
    .map(([name, value]) => `<input type="hidden" name="${escape(name)}" value="${escape(value)}">`)
    .join("");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title>
<style>
*{box-sizing:border-box;margin:0}
body{min-height:100vh;display:grid;place-items:center;padding:16px;background:#0b0b0c;color:#eee;font-family:system-ui,sans-serif}
form{width:100%;max-width:360px;display:grid;gap:14px;padding:28px;border:1px solid #26262a;border-radius:14px;background:#121214}
svg{width:32px;height:32px}
h1{font-size:20px}
p{font-size:14px;color:#9a9aa2;line-height:1.5}
input,button{width:100%;padding:13px;border-radius:9px;font-size:16px}
input[type=password]{border:1px solid #34343a;background:#0b0b0c;color:#eee}
button{border:0;background:#eee;color:#0b0b0c;font-weight:600}
.error{color:#ff7a7a}
</style>
</head>
<body>
<form method="post" action="/authorize">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
<h1>${escape(title)}</h1>
<p>Enter your access key to allow <b>${escape(host)}</b> to use this server.</p>
${error ? `<p class="error">${escape(error)}</p>` : ""}
${hidden}
<input type="password" name="key" placeholder="MCP_KEY" autocomplete="current-password" required>
<button type="submit">Authorize</button>
</form>
</body>
</html>`;

  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-frame-options": "DENY",
      "content-security-policy":
        `default-src 'none'; style-src 'unsafe-inline'; form-action 'self' ${origins.join(" ")}; frame-ancestors 'none'`
    }
  });
}
