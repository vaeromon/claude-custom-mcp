import html
import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "")
SANS = "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
BG, PANEL, LINE, TXT, MUTED = "#0f1419", "#1a212b", "#2d3744", "#e6edf3", "#8b98a8"
CLAUDE, CF, DEV = "#d97757", "#f6821f", "#3fb950"
e = html.escape

def svg(w, h, body, title):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" aria-label="{e(title)}">
<title>{e(title)}</title>
<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{MUTED}"/></marker></defs>
<rect width="{w}" height="{h}" rx="14" fill="{BG}"/>
{body}
</svg>
'''

def text(x, y, s, size=14, fill=TXT, weight=400, anchor="middle", mono=False):
    fam = MONO if mono else SANS
    return f'<text x="{x}" y="{y}" font-family="{fam}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{e(s)}</text>'

def box(x, y, w, h, color, title, lines):
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{color}" stroke-width="2"/>',
           f'<rect x="{x}" y="{y}" width="{w}" height="6" rx="3" fill="{color}"/>',
           text(x + w/2, y + 38, title, 17, TXT, 700)]
    for i, l in enumerate(lines):
        out.append(text(x + w/2, y + 62 + i*20, l, 13, MUTED))
    return "\n".join(out)

def arrow(x1, y1, x2, y2, dash=False, both=False):
    d = ' stroke-dasharray="6 5"' if dash else ''
    s = ' marker-start="url(#a)"' if both else ''
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{MUTED}" stroke-width="2"{d} marker-end="url(#a)"{s}/>'

# ---------- architecture ----------
def architecture():
    b = []
    b.append(text(450, 34, "How it fits together", 15, MUTED, 600))
    b.append(box(30, 70, 220, 110, CLAUDE, "Claude", ["claude.ai / app", "MCP client"]))
    b.append(box(340, 70, 220, 110, CF, "Cloudflare Worker", ["OAuth login · MCP endpoint", "remembers tunnel URL"]))
    b.append(box(650, 70, 220, 110, DEV, "Your device", ["agent + your tools", "Termux, Pi, server…"]))
    b.append(arrow(252, 125, 338, 125, both=True))
    b.append(arrow(562, 125, 648, 125, both=True))
    b.append(text(295, 108, "HTTPS", 12, TXT, 600))
    b.append(text(295, 150, "OAuth", 12, MUTED))
    b.append(text(605, 108, "Tunnel", 12, TXT, 600))
    b.append(text(605, 150, "cloudflared", 12, MUTED))
    # register path
    b.append(f'<path d="M760 182 V222 H450 V184" fill="none" stroke="{MUTED}" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#a)"/>')
    b.append(text(605, 214, "agent registers its tunnel URL every 60 s", 12, MUTED))
    b.append(text(450, 262, "No open ports and no static IP: the device only connects outward.", 13, TXT))
    return svg(900, 284, "\n".join(b), "Architecture: Claude to Cloudflare Worker to a tunnel to your device")

# ---------- steps ----------
STEPS = {
 "en": ("Set up in four steps", [
   ("Run the agent", "npm run setup", "prints MCP_KEY and", "TERMUX_KEY", DEV),
   ("Deploy the Worker", "wrangler deploy", "add both keys as", "Worker secrets", CF),
   ("Start the agent", "./start.sh", "wait for “Tunnel URL", "sent to Worker”", DEV),
   ("Connect Claude", "…/mcp", "add custom connector,", "enter MCP_KEY", CLAUDE)]),
 "id": ("Pasang dalam empat langkah", [
   ("Jalankan agent", "npm run setup", "menampilkan MCP_KEY dan", "TERMUX_KEY", DEV),
   ("Deploy Worker", "wrangler deploy", "isi kedua kunci sebagai", "secret Worker", CF),
   ("Mulai agent", "./start.sh", "tunggu “Tunnel URL", "sent to Worker”", DEV),
   ("Sambung Claude", "…/mcp", "tambah custom connector,", "isi MCP_KEY", CLAUDE)]),
}
def steps(lang):
    head, items = STEPS[lang]
    b = [text(460, 34, head, 15, MUTED, 600)]
    w, gap, x0, y = 200, 27, 20, 60
    for i, (t, code, l1, l2, col) in enumerate(items):
        x = x0 + i*(w+gap)
        b.append(f'<rect x="{x}" y="{y}" width="{w}" height="170" rx="12" fill="{PANEL}" stroke="{LINE}" stroke-width="1.5"/>')
        b.append(f'<circle cx="{x+30}" cy="{y+32}" r="16" fill="{col}"/>')
        b.append(text(x+30, y+38, str(i+1), 16, "#0f1419", 800))
        b.append(text(x+56, y+38, t, 15, TXT, 700, "start"))
        b.append(f'<rect x="{x+14}" y="{y+68}" width="{w-28}" height="32" rx="7" fill="{BG}" stroke="{LINE}"/>')
        b.append(text(x+w/2, y+89, code, 13, TXT, 400, "middle", True))
        b.append(text(x+w/2, y+128, l1, 13, MUTED))
        b.append(text(x+w/2, y+148, l2, 13, MUTED))
        if i < 3:
            b.append(arrow(x+w+3, y+85, x+w+gap-3, y+85))
    return svg(920, 250, "\n".join(b), head)

# ---------- request flow ----------
FLOW = {
 "en": ("What happens when Claude calls a tool", [
   "tools/call + access token", "checks token, finds tunnel URL", "POST /call + TERMUX_KEY",
   "runs your tool", "result", "result shown in the chat"]),
 "id": ("Yang terjadi saat Claude memanggil tool", [
   "tools/call + access token", "cek token, cari URL tunnel", "POST /call + TERMUX_KEY",
   "menjalankan tool", "hasil", "hasil tampil di chat"]),
}
def flow(lang):
    head, L = FLOW[lang]
    xs = [130, 450, 770]
    cols = [CLAUDE, CF, DEV]
    names = ["Claude", "Worker", "Agent"]
    b = [text(450, 30, head, 15, MUTED, 600)]
    for x, c, n in zip(xs, cols, names):
        b.append(f'<rect x="{x-60}" y="48" width="120" height="34" rx="8" fill="{PANEL}" stroke="{c}" stroke-width="2"/>')
        b.append(text(x, 70, n, 14, TXT, 700))
        b.append(f'<line x1="{x}" y1="82" x2="{x}" y2="372" stroke="{LINE}" stroke-width="2" stroke-dasharray="4 5"/>')
    def badge(n, x, y):
        b.append(f'<circle cx="{x}" cy="{y}" r="10" fill="{MUTED}"/>')
        b.append(text(x, y+4, str(n), 12, BG, 800))
    def msg(n, y, x1, x2, label):
        sgn = 1 if x2 > x1 else -1
        b.append(arrow(x1+4*sgn, y, x2-4*sgn, y))
        mid = (x1+x2)/2
        b.append(text(mid, y-8, label, 13, TXT))
        badge(n, min(x1, x2)+24, y-12)
    def note(n, y, x, label, side):
        dx = 44 if side == "r" else -44
        b.append(f'<path d="M{x+4*(1 if side=="r" else -1)} {y-14} h{dx} v28 h{-dx+8*(-1 if side=="r" else 1)}" fill="none" stroke="{MUTED}" stroke-width="2" marker-end="url(#a)"/>')
        badge(n, x+(dx+22 if side=="r" else dx-22), y)
        b.append(text(x+(dx+40 if side=="r" else dx-40), y+5, label, 13, TXT, 400, "start" if side=="r" else "end"))
    msg(1, 120, xs[0], xs[1], L[0])
    note(2, 175, xs[1], L[1], "r")
    msg(3, 235, xs[1], xs[2], L[2])
    note(4, 290, xs[2], L[3], "l")
    msg(5, 335, xs[2], xs[1], L[4])
    msg(6, 365, xs[1], xs[0], L[5])
    return svg(900, 392, "\n".join(b), head)

open(OUT+"architecture.svg","w").write(architecture())
for l in ("en","id"):
    open(OUT+f"steps.{l}.svg","w").write(steps(l))
    open(OUT+f"flow.{l}.svg","w").write(flow(l))
