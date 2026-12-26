# XersMusic Website — versi Vercel

Full gratis, full jalan di Vercel, tanpa server yang harus nyala terus:

- **Rating & Ulasan** tersimpan di **Upstash Redis** (database gratis, terpisah dari Vercel tapi gampang disambungkan)
- **Bot Telegram** pakai mode **webhook** — Telegram yang kirim pesan ke endpoint kamu, bukan bot yang terus-menerus "nanya" ke Telegram, jadi cocok buat serverless

> Catatan: Vercel sendiri sudah tidak punya database bawaan (dulu ada "Vercel KV" tapi sudah dipensiunkan Desember 2026). Makanya versi ini pakai **Upstash** langsung — gratis, dan tetap gampang disambungkan ke project Vercel kamu.

## Struktur folder

```
xersmusic-vercel/
├── index.html            ← halaman utama website
├── assets/               ← gambar screenshot
├── api/
│   ├── config.js         ← GET /api/config
│   ├── reviews.js        ← GET & POST /api/reviews
│   └── telegram-webhook.js ← POST /api/telegram-webhook (dipanggil Telegram)
├── package.json
├── .env.example
└── README.md
```

File-file di `api/` otomatis jadi endpoint oleh Vercel (misal `api/config.js` → `/api/config`), tidak perlu konfigurasi tambahan.

## Langkah 1 — Bikin database Redis gratis di Upstash

1. Daftar/login di https://console.upstash.com (bisa pakai akun GitHub/Google)
2. **Create Database** → pilih tipe **Redis** → kasih nama bebas (misal `xersmusic`) → pilih region terdekat (misal Singapore) → **Create**
3. Di halaman database tadi, cari bagian **REST API** → copy nilai **UPSTASH_REDIS_REST_URL** dan **UPSTASH_REDIS_REST_TOKEN** — nanti dipakai di Langkah 3

## Langkah 2 — Deploy ke Vercel

**Via dashboard (paling gampang):**
1. Push folder project ini ke repo GitHub
2. Login https://vercel.com → **Add New** → **Project** → import repo tadi
3. Framework preset biarkan **Other** (otomatis terdeteksi karena ada `index.html` + folder `api/`)
4. Klik **Deploy**

**Via CLI (alternatif):**
```bash
npm install
npx vercel --prod
```
(Jalankan dari root folder project ini, ikuti instruksi login di terminal)

## Langkah 3 — Set environment variables

Di dashboard Vercel: buka project kamu → **Settings** → **Environment Variables**, tambahkan (centang semua environment: Production, Preview, Development):

| Nama | Isi |
|---|---|
| `UPSTASH_REDIS_REST_URL` | dari Langkah 1 |
| `UPSTASH_REDIS_REST_TOKEN` | dari Langkah 1 |
| `BOT_TOKEN` | Token bot dari **@BotFather** di Telegram |
| `OWNER_ID` | ID Telegram kamu (chat ke **@userinfobot** untuk tahu ID kamu) |
| `TELEGRAM_WEBHOOK_SECRET` | String acak bikin sendiri, contoh hasil `openssl rand -hex 24` — buat memastikan request webhook beneran dari Telegram |
| `ENFORCE_IP_CHECK` | `true` (default) atau `false` kalau banyak user asli berbagi IP yang sama |

Setelah menambah environment variable, **redeploy** project (Vercel butuh redeploy supaya variable baru kebaca) — buka tab **Deployments** → titik tiga di deployment terakhir → **Redeploy**.

## Langkah 4 — Daftarkan webhook ke Telegram

Setelah project live di `https://nama-project-kamu.vercel.app`, jalankan sekali dari terminal/komputer mana saja (ganti bagian `<...>`):

```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://nama-project-kamu.vercel.app/api/telegram-webhook",
    "secret_token": "<TELEGRAM_WEBHOOK_SECRET>"
  }'
```

Ganti `<BOT_TOKEN>` dan `<TELEGRAM_WEBHOOK_SECRET>` sesuai yang kamu isi di Langkah 3, dan ganti URL dengan domain Vercel kamu sendiri.

Kalau sukses, responsnya `{"ok":true,"result":true,"description":"Webhook was set"}`.

## Langkah 5 — Tes

1. Chat bot kamu di Telegram, ketik `/start` → harus dibalas daftar perintah
2. Ketik `/update https://contoh.com/XersMusic-terbaru.apk` → bot balas konfirmasi, dan tombol **Download APK** di website otomatis pakai link baru (cek lewat `https://nama-project-kamu.vercel.app/api/config`)
3. Ketik `/status` → cek link yang lagi aktif
4. Buka website → coba kirim rating & ulasan → coba kirim lagi dari browser yang sama, harus ditolak ("sudah pernah memberi ulasan")

## Catatan penting

- Semua kode di `api/*.js` sudah saya tes jalan secara penuh (simulasi protokol Upstash, submit rating, cek duplikat, update link via webhook, dan cek keamanan: request tanpa secret token yang benar ditolak, user selain owner diabaikan).
- Kode helper Upstash sengaja ditulis ulang (bukan di-*import* dari satu file bersama) di tiap file `api/*.js`. Ini karena ada isu dikenal di Vercel: *file* bersama yang di-*import* lewat *relative path* antar *function* kadang gagal ter-*bundle* dengan benar saat deploy (error `Cannot find module` di runtime meski build sukses). Jadi tiap *function* dibuat berdiri sendiri demi keandalan — sedikit duplikasi kode, tapi dijamin jalan.
- Upstash free plan sudah lebih dari cukup untuk ukuran website kayak gini (ribuan command per hari, 256MB storage).
- Mau tes dulu di lokal sebelum deploy? Buat file `.env.local` isinya sama kayak `.env.example` (tapi sudah diisi nilai asli), lalu jalankan `npm install && npx vercel dev` (perlu login Vercel CLI dulu).
