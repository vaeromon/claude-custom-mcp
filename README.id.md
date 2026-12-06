<div align="center">

# claude-custom-mcp

**Beri Claude tool yang berjalan di perangkatmu sendiri.**<br>
Server [MCP](https://modelcontextprotocol.io) self-hosted yang dibuat untuk Claude: HP dengan Termux, Raspberry Pi, atau server rumah, tanpa membuka port.

[![CI](https://github.com/vaeromon/claude-custom-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/vaeromon/claude-custom-mcp/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-blue)
![Node.js 20.12+](https://img.shields.io/badge/node-%E2%89%A520.12-339933?logo=nodedotjs&logoColor=white)
![Cloudflare Workers free plan](https://img.shields.io/badge/Cloudflare-Workers%20free%20plan-F6821F?logo=cloudflare&logoColor=white)
![Zero dependencies](https://img.shields.io/badge/runtime%20dependencies-0-success)

[English](README.md) · [Bahasa Indonesia](README.id.md)

<img src="docs/img/architecture.svg" alt="Claude terhubung lewat HTTPS dan OAuth ke Cloudflare Worker, yang menjangkau perangkatmu lewat Quick Tunnel" width="100%">

</div>

<table>
<tr>
<td width="33%" valign="top"><b>🔐 Privat secara default</b><br>OAuth 2.1 dengan PKCE. Satu kunci yang kamu pegang. Token berumur pendek dan berganti.</td>
<td width="33%" valign="top"><b>🧩 Tambah tool dengan satu file</b><br>Taruh folder di <code>termux/tools/</code>, restart. Tanpa deploy ulang.</td>
<td width="33%" valign="top"><b>💸 Gratis dijalankan</b><br>Paket gratis Cloudflare dan Quick Tunnel gratis. Tanpa dependensi runtime.</td>
</tr>
</table>

## Contents

[Mulai cepat](#mulai-cepat) · [Cara kerja](#cara-kerja) · [Konfigurasi](#konfigurasi) · [Menambah tool](#menambah-tool) · [Keamanan](#keamanan) · [Pemecahan masalah](#pemecahan-masalah) · [Kontribusi](#pengembangan)

## Mulai cepat

<img src="docs/img/steps.id.svg" alt="Empat langkah: jalankan agent, deploy Worker, mulai agent, sambung ke Claude" width="100%">

### 1. Jalankan agent

<details open>
<summary><b>Termux (Android)</b></summary>

```sh
pkg install nodejs cloudflared git
git clone https://github.com/vaeromon/claude-custom-mcp && cd claude-custom-mcp/termux
npm run setup
```
</details>

<details>
<summary><b>Linux, macOS, Raspberry Pi, server</b></summary>

Pasang Node.js 20.12+ dan [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/), lalu:

```sh
git clone https://github.com/vaeromon/claude-custom-mcp && cd claude-custom-mcp/termux
npm run setup
```
</details>

`setup` membuat `termux/.env` dan menampilkan `MCP_KEY` dan `TERMUX_KEY`. Simpan keduanya untuk langkah 2.

### 2. Deploy Worker

<details open>
<summary><b>Opsi A: tombol Deploy</b> (termudah)</summary>

Klik untuk men-deploy salinanmu sendiri:

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/vaeromon/claude-custom-mcp/tree/main/worker)

Isi `MCP_KEY` dan `TERMUX_KEY` saat diminta.
</details>

<details>
<summary><b>Opsi B: integrasi Git</b> (deploy otomatis tiap push)</summary>

Fork repo ini. Di dashboard Cloudflare: **Workers & Pages > Create > Import a repository**.

| Kolom | Isi |
|---|---|
| Root directory | `worker` |
| Deploy command | `npx wrangler deploy` |

Setelah deploy pertama, tambah dua **Secret** di *Settings > Variables and Secrets*: `MCP_KEY` dan `TERMUX_KEY`.
</details>

<details>
<summary><b>Opsi C: command line</b></summary>

```sh
cd worker && npm install
npx wrangler login
npx wrangler secret put MCP_KEY
npx wrangler secret put TERMUX_KEY
npx wrangler deploy
```
</details>

URL-mu: `https://claude-custom-mcp.<subdomain-kamu>.workers.dev`. Isikan ke `termux/.env` sebagai `WORKER_URL`, atau jalankan `npm run setup -- --url <url>`.

### 3. Mulai agent

```sh
cd termux && ./start.sh
```

Jika gagal (misalnya `Permission denied`), pakai salah satu ini. `sh start.sh` juga menjaga Termux tetap menyala; `npm start` jalan di sistem mana pun.

```sh
sh start.sh
npm start
```

Tunggu sampai muncul **`Tunnel URL sent to Worker`**.

### 4. Sambungkan ke Claude

1. **Customize > Connectors > Add custom connector**
2. URL: `https://<url-worker-kamu>/mcp`
3. Authentication: OAuth, registrasi client otomatis
4. Di halaman yang muncul, masukkan `MCP_KEY`
5. Di chat, minta Claude menjalankan `ping_termux`

> [!NOTE]
> Paket gratis Claude hanya bisa satu custom connector.

## Cara kerja

<img src="docs/img/flow.id.svg" alt="Urutan: Claude memanggil tool, Worker cek token dan cari URL tunnel, meneruskan ke agent, lalu mengembalikan hasil" width="100%">

Agent menjalankan Cloudflare Quick Tunnel yang URL-nya berubah tiap restart. Agent mendaftarkan URL terbaru ke Worker tiap menit, jadi Worker selalu tahu ke mana harus mengirim panggilan.

<details>
<summary><b>Struktur repo</b></summary>

```
worker/                     Cloudflare Worker
  wrangler.jsonc            pengaturan (nama, domain, vars)
  src/index.js              routing
  src/core/                 MCP, OAuth, register, store, klien termux
  src/tools/<nama>/         tool yang jalan di Worker
  scripts/gen-tools.js      daftar tool dibuat otomatis
termux/                     agent untuk perangkatmu
  agent.js                  server lokal + tunnel + pendaftaran
  setup.js                  pembuat kunci
  tools/<nama>/             tool yang jalan di perangkatmu
docs/                       panduan dan diagram (img/generate.py membuat ulang SVG)
test/                       npm test
```
</details>

## Konfigurasi

Pengaturan Worker ada di `worker/wrangler.jsonc` bagian `vars`. Kunci adalah secret dan tidak pernah ditaruh di file itu.

| Nama | Lokasi | Default | Fungsi |
|---|---|---|---|
| `MCP_KEY` | Secret Worker | wajib | Kata sandi di halaman login, juga penanda tangan token. Minimal 32 karakter. |
| `TERMUX_KEY` | Secret Worker + `termux/.env` | wajib | Kunci bersama Worker dan agent. Minimal 32 karakter, berbeda dari `MCP_KEY`. |
| `SERVER_NAME` | Var Worker | `claude-custom-mcp` | Nama di halaman login dan `serverInfo` MCP. |
| `ALLOWED_REDIRECT_URIS` | Var Worker | callback Claude | Redirect URI OAuth yang boleh dipakai client, pisah koma. Harus `https://` (atau `http://localhost`). |
| `TOOL_TIMEOUT_MS` | Var Worker | `15000` | Batas tunggu panggilan tool Termux. |
| `MAX_RESULT_CHARS` | Var Worker | `100000` | Hasil tool terpanjang yang dikirim ke Claude; sisanya dipotong. |
| `WORKER_URL` | `termux/.env` | wajib | URL Worker-mu. Harus `https://` (atau `http://localhost` untuk pengembangan lokal). |
| `PORT` | `termux/.env` | `3939` | Port lokal agent (hanya 127.0.0.1). |
| `TOOL_TIMEOUT_MS` | `termux/.env` | `14000` | Agent menghentikan tool setelah selama ini. Buat lebih kecil dari nilai Worker. |
| `MAX_CONCURRENT` | `termux/.env` | `4` | Jumlah panggilan tool bersamaan; selebihnya dijawab "sibuk". |

<details>
<summary><b>Pakai domain sendiri</b></summary>

Hapus komentar `routes` di `wrangler.jsonc`, isi domainmu, dan ubah `workers_dev` jadi `false`. Domain harus ada di akun Cloudflare-mu dan belum punya DNS record dengan nama itu.
</details>

<details>
<summary><b>Jalankan Worker secara lokal</b></summary>

```sh
cp worker/.dev.vars.example worker/.dev.vars   # isi kedua kunci
npm run dev
```
</details>

## Menambah tool

Salin `termux/tools/_template` ke `termux/tools/tool_ku`, ubah, restart agent. Tool yang harus jalan di Worker taruh di `worker/src/tools/`. Panduan lengkap: [docs/tools.md](docs/tools.md) (bahasa Inggris).

## Keamanan

Tool menjalankan kode di perangkatmu atas nama AI, jadi baca [SECURITY.md](SECURITY.md) sebelum membuat tool yang kuat.

- Login memakai OAuth dengan PKCE. Hanya redirect URI yang kamu izinkan yang bisa mendaftar.
- Access token berlaku 1 jam. Refresh token 30 hari dan sekali pakai (diganti tiap dipakai).
- Ganti kunci: `npm run setup -- --renew`, perbarui kedua secret Worker, restart agent, sambungkan ulang connector. Mengganti `MCP_KEY` mencabut semua token.

## Pemecahan masalah

<details>
<summary><b><code>ping_termux</code> bilang "down"</b></summary>
Agent jalan? <code>cloudflared</code> terpasang? Cari <code>Tunnel URL sent to Worker</code> di output agent.
</details>

<details>
<summary><b>Claude gagal tersambung padahal kunci benar</b></summary>
Bot Fight Mode atau aturan WAF di domainmu mungkin memblokir permintaan.
</details>

<details>
<summary><b>Tool baru tidak muncul</b></summary>
Putuskan lalu sambungkan ulang connector, lalu buka chat baru.
</details>

<details>
<summary><b>Tunnel tidak mau jalan</b></summary>
Quick Tunnel tidak jalan jika ada <code>~/.cloudflared/config.yaml</code>.
</details>

<details>
<summary><b>Agent dibunuh Android</b></summary>
Matikan optimasi baterai untuk Termux.
</details>

> [!WARNING]
> Quick Tunnel ditujukan untuk testing: tanpa jaminan uptime, dan URL berubah tiap restart (sudah ditangani otomatis). Untuk yang permanen, pakai Cloudflare Tunnel bernama dan sesuaikan `termux/lib/tunnel.js`.

## Pengembangan

```sh
npm test
```

Lihat [CONTRIBUTING.md](CONTRIBUTING.md). Lisensi [MIT](LICENSE).
