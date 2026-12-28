# 🚀 Panduan Setup Production Propertika AI (Tahap 1)

> **Estimasi waktu:** 2-4 jam (bagian besar menunggu verifikasi domain/email)
> **Prasyarat:** Akun Google, Cloudflare, Cloudinary, Midtrans

---

## 📋 CHECKLIST RINGKAS

| # | Layanan | Status | Waktu |
|---|---------|--------|-------|
| 1 | Firebase Auth + Firestore + App Check | ☐ | 30 menit |
| 2 | Cloudflare Workers AI (gratis) | ☐ | 10 menit |
| 3 | Cloudinary (gratis 25GB) | ☐ | 10 menit |
| 4 | Midtrans Snap (Sandbox → Production) | ☐ | 20 menit |
| 5 | Google Gemini API + Billing | ☐ | 15 menit |
| 6 | Deploy Firestore Rules | ☐ | 5 menit |
| 7 | Build & Test Local | ☐ | 10 menit |
| 8 | Deploy ke Hosting (Railway/Render/VPS) | ☐ | 30 menit |

---

## 1️⃣ FIREBASE CONSOLE SETUP

### 1.1 Buka Project Firebase
```
https://console.firebase.google.com/project/smooth-icon-clkcn
```
> Project ID dari `firebase-applet-config.json`: **`smooth-icon-clkcn`**

### 1.2 Enable Authentication Providers
1. **Authentication** → **Sign-in method**
2. Aktifkan **Email/Password** → Save
3. Aktifkan **Google** → Isi:
   - Project support email: email Anda
   - Authorized domains: `localhost`, domain production Anda
4. **Settings** → **Authorized domains** → Tambah:
   - `localhost`
   - Domain production Anda (misal: `propertika.ai`)

### 1.3 Buat Database Firestore
1. **Firestore Database** → **Create database**
2. Pilih **Native mode**
3. Lokasi: `asia-southeast1` (Singapura) atau terdekat
4. Rules: **Start in production mode** (nanti di-deploy via CLI)

### 1.4 Setup Admin Pertama (setelah service account)
Cara yang disarankan — aman dari salah project/database:
```bash
npm run admin:create -- --uid "<UID>" --email "email-anda@gmail.com"
```
Script menulis `admins/{uid}` ke database yang dipakai aplikasi
(`VITE_FIREBASE_FIRESTORE_DB`) dan **menolak** service account dari project lain.

Manual (kalau terpaksa): Firebase Console → pilih project **smooth-icon-clkcn**
→ Firestore → pilih database **`ai-studio-propertikaai-...`** (bukan `(default)`,
bukan project lain) → Start collection `admins` → Document ID = **UID**
→ field `email` = email Anda.

### 1.5 App Check (reCAPTCHA Enterprise) - WAJIB Production
1. **App Check** → **Apps** → **Register app** → **Web**
2. Provider: **reCAPTCHA Enterprise (Fraud Defense)** ⚠️ BUKAN reCAPTCHA v3 classic
3. Domain: `localhost`, domain production
4. **Copy Site Key** → Isi ke `.env`: `VITE_FIREBASE_APP_CHECK_SITE_KEY`
5. **App Check** → **Apps** → **Manage debug tokens** → **Add debug token** → Copy
   → Isi ke `.env.local`: `VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN` (hanya dev!)

### 1.6 Service Account (Firebase Admin SDK)
1. **Project Settings** (⚙️) → **Service accounts** → **Generate new private key**
   (pastikan project yang terbuka = **smooth-icon-clkcn**)
2. Download JSON, lalu escape otomatis:
   ```powershell
   .\scripts\escape-service-account.ps1 -InputFile .\service-account.json -OutputFile sa.txt
   ```
3. Paste isi `sa.txt` ke `.env` sebagai **satu baris**: `FIREBASE_SERVICE_ACCOUNT=...`
4. Cek: `npm run verify:online` → harus muncul `✅ Firebase Admin: smooth-icon-clkcn`

---

## 2️⃣ CLOUDFLARE WORKERS AI (GRATIS - UNTUK FITUR GAMBAR)

> **Kenapa Cloudflare?** Model gambar Gemini **butuh billing aktif** (Free tier = 0 quota). Cloudflare gratis 10k neuron/hari, no credit card.

### 2.1 Daftar & Setup
1. Buka: https://dash.cloudflare.com/sign-up
2. Login → **Workers & Pages** → **AI** (sidebar kiri)
3. **Enable Workers AI** → Pilih plan **Free**

### 2.2 Ambil Credentials
**Account ID:** Dari URL dashboard: `https://dash.cloudflare.com/<ACCOUNT_ID>/workers`
→ Copy `ACCOUNT_ID` → `.env`: `CLOUDFLARE_ACCOUNT_ID`

**API Token:**
1. **My Profile** (icon user kanan atas) → **API Tokens** → **Create Token**
2. Template: **Custom token** → Name: `Propertika Workers AI`
3. Permissions:
   - Account > Workers AI > Edit
4. **Continue to summary** → **Create Token** → Copy
→ `.env`: `CLOUDFLARE_API_TOKEN`

### 2.3 Test (Optional)
```bash
curl -X POST "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/ai/run/@cf/black-forest-labs/flux-2-klein-4b" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"prompt":"test","seed":1}'
```

---

## 3️⃣ CLOUDINARY (GRATIS 25GB - UNTUK FOTO PERMANEN)

### 3.1 Daftar
1. https://cloudinary.com/users/register/free
2. Verifikasi email

### 3.2 Ambil Credentials
Dashboard → **Account Details** → Copy:
- **Cloud Name** → `.env`: `CLOUDINARY_CLOUD_NAME`
- **API Key** → `.env`: `CLOUDINARY_API_KEY`
- **API Secret** → `.env`: `CLOUDINARY_API_SECRET`

### 3.3 Setup Upload Preset (Optional tapi Recommended)
1. **Settings** → **Upload** → **Upload presets** → **Add upload preset**
2. Signing mode: **Unsigned** (untuk client-side) atau **Signed** (lebih aman, via server)
3. Folder: `propertika` → Save

---

## 4️⃣ MIDTRANS SNAP (PEMBAYARAN ONLINE)

### 4.1 Daftar & Sandbox
1. https://dashboard.midtrans.com/register
2. Verifikasi email → Login
3. **Environment** → **Sandbox** (untuk testing)

### 4.2 Ambil Server Key (Sandbox)
1. **Settings** → **Access Keys** → **Sandbox**
2. Copy **Server Key** → `.env`: `MIDTRANS_SERVER_KEY`
3. Set `.env`: `MIDTRANS_IS_PRODUCTION=false`

### 4.3 Setup Webhook URL
1. **Settings** → **Configuration** → **Payment Notification**
2. **Payment Notification URL**: `https://DOMAIN_ANDA/api/payments/midtrans/webhook`
   - Local testing: gunakan ngrok/cloudflared (lihat bawah)
3. **Save**

### 4.4 Testing Local dengan ngrok
```bash
# Terminal 1: jalankan app
npm run dev

# Terminal 2: expose localhost
npx ngrok http 3000
# Copy URL https://xxx.ngrok-free.app
```
Update Midtrans webhook URL: `https://xxx.ngrok-free.app/api/payments/midtrans/webhook`

### 4.5 Simulasi Webhook Local (tanpa ngrok)
```bash
# Pastikan server jalan di localhost:3000
npm run midtrans:simulate
```

### 4.6 Go Production
1. **Environment** → **Production** di dashboard Midtrans
2. Copy **Production Server Key** → Update `.env`: `MIDTRANS_SERVER_KEY`
3. Set `.env`: `MIDTRANS_IS_PRODUCTION=true`
4. Update webhook URL ke domain production

---

## 5️⃣ GOOGLE GEMINI API (UNTUK TEKS & ANALISIS GAMBAR)

### 5.1 Ambil API Key
1. https://aistudio.google.com/apikey
2. **Create API Key** → Copy → `.env`: `GEMINI_API_KEY`

### 5.2 WAJIB: Enable Billing untuk Model Gambar
> ⚠️ **PENTING:** Model gambar Gemini (`gemini-3.1-flash-image`) **Free tier quota = 0**.
> Harus enable billing di Google Cloud project yang sama.

1. https://console.cloud.google.com/billing
2. Link project yang digunakan API Key → **Enable billing**
3. Set budget alert (recommended: $10/bulan)

### 5.3 Test API
```bash
curl -X POST "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=$GEMINI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"contents":[{"parts":[{"text":"Halo"}]}]}'
```

---

## 6️⃣ DEPLOY FIRESTORE RULES

```bash
# Install Firebase CLI (kalau belum)
npm install -g firebase-tools

# Login dengan akun Google PEMILIK project smooth-icon-clkcn
firebase login:add

# Pastikan akun & project benar (jangan pakai akun lain)
firebase login:list
firebase projects:list

# Deploy rules (script sudah mengunci --project, aman)
npm run rules:deploy
```

> ⚠️ `.firebaserc` default sekarang `smooth-icon-clkcn`. Jangan jalankan
> `firebase deploy` tanpa `--project` memakai akun yang punya akses ke project lain.
>
> Rules bisa diuji lokal tanpa kredensial cloud: `npm run test:rules` (45 test).

**Verifikasi:** Buka Firebase Console → Firestore → Rules → Pastikan versi terbaru aktif.

---

## 7️⃣ BUILD & TEST LOCAL

### 7.1 Siapkan .env
```bash
cp .env.example .env
# Edit .env isi semua nilai yang diperlukan (wajib: Firebase, Midtrans, Cloudflare, Cloudinary)
```

### 7.2 Install & Build
```bash
npm ci
npm run typecheck    # TypeScript check
npm test             # Unit tests
npm run build        # Production build
```

### 7.3 Jalankan Production Mode Local
```bash
npm start
# Server jalan di http://localhost:3000
```
Jika port 3000 sudah dipakai aplikasi lain (gejala: `/api/health` hanya berisi
`{"status":"ok","time":...}`), jalankan di port lain:

```powershell
$env:PORT=3100; npm run dev
```

### 7.4 Health Check & Verifikasi Kredensial
```bash
curl -s http://localhost:3000/api/health | jq
```
Atau sekaligus cek isi `.env` **dan** tes kredensial ke layanan aslinya:
```bash
npm run verify:online                 # port 3000
npm run verify:online -- --port 3100  # port lain
```
Perintah ini mengetes Gemini, Cloudflare, Cloudinary, dan Firebase Admin
(service account) secara langsung, jadi kunci yang salah langsung ketahuan.

**Harus response:**
```json
{
  "status": "ok",
  "aiEnabled": true,
  "imageProvider": "cloudflare",
  "storageDriver": "cloudinary",
  "ordersServerEnabled": true,
  "paymentsEnabled": true,
  "appCheckRequired": false,
  "quotaBackend": "auto"
}
```

### 7.5 Test Manual Checklist
- [ ] Buka http://localhost:3000 → Homepage load
- [ ] `/daftar` → Register email/password → Verifikasi email
- [ ] `/masuk` → Login → Redirect ke halaman sebelumnya
- [ ] `/properti` → Catalog tampil, filter jalan
- [ ] `/ai-studio` → Cek status AI (hijau = aktif)
- [ ] `/ai-deskripsi` (butuh login) → Generate deskripsi
- [ ] `/ai-room-makeover` → Upload foto → Generate (Cloudflare)
- [ ] Keranjang → Checkout COD → Order created
- [ ] `/dashboard-seller` → Pasang listing
- [ ] `/admin` (butuh admin) → Voucher, banner, audit log

---

## 8️⃣ DEPLOY KE HOSTING

### Opsi A: Railway (Recommended - Easy, Gratis $5/bulan)
```bash
# 1. Install Railway CLI
npm install -g @railway/cli

# 2. Login & link project
railway login
railway link

# 3. Set environment variables di Railway dashboard
#    (Copy semua dari .env ke Railway Variables)

# 4. Deploy
railway up
```

### Opsi B: Render (Free tier available)
1. Connect GitHub repo
2. Build Command: `npm ci && npm run build`
3. Start Command: `npm start`
4. Add all env vars di Environment Variables
5. **Disk:** Add persistent disk untuk `/uploads` (atau pakai Cloudinary)

### Opsi C: VPS (Ubuntu + PM2 + Nginx)
```bash
# Server setup
sudo apt update && sudo apt install -y nodejs npm nginx certbot python3-certbot-nginx

# Clone & build
git clone <repo> /var/www/propertika
cd /var/www/propertika
npm ci && npm run build

# PM2
npm install -g pm2
pm2 start server.js --name propertika
pm2 startup
pm2 save

# Nginx reverse proxy
sudo tee /etc/nginx/sites-available/propertika <<'EOF'
server {
    listen 80;
    server_name propertika.ai www.propertika.ai;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF
sudo ln -s /etc/nginx/sites-available/propertika /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# SSL
sudo certbot --nginx -d propertika.ai -d www.propertika.ai
```

---

## 🔧 TROUBLESHOOTING COMMON ISSUES

| Error | Penyebab | Solusi |
|-------|----------|--------|
| `HTTP 503: Pembuatan pesanan server belum siap` | Firebase Admin SDK tidak terkonfigurasi | Set `FIREBASE_SERVICE_ACCOUNT` di .env |
| `HTTP 503: Verifikasi aplikasi belum siap` | App Check required tapi Admin SDK belum ready | Set `FIREBASE_SERVICE_ACCOUNT` + `VITE_FIREBASE_APP_CHECK_SITE_KEY` |
| `HTTP 429: Kuota pembuatan gambar tidak tersedia` | Gemini image butuh billing | Enable billing GCP ATAU pakai Cloudflare (set `IMAGE_PROVIDER=cloudflare`) |
| `HTTP 401: Signature notifikasi pembayaran tidak valid` | Midtrans webhook signature mismatch | Pastikan `MIDTRANS_SERVER_KEY` benar (sandbox vs production) |
| `Firebase: Auth domain not authorized` | Domain belum di Authorized domains | Firebase Console > Auth > Settings > Authorized domains |
| `CORS error` | Vite dev server vs Express | Production mode sudah handle, dev mode pakai Vite middleware |
| `Upload foto gagal` | Cloudinary credentials salah / local disk full | Cek `CLOUDINARY_*` atau disk space |

---

## 📞 SUPPORT & NEXT STEPS

Setelah **Tahap 1 selesai** (semua health check hijau):
1. **Tahap 2:** Setup monitoring (Loki/Grafana), alerting, Sentry
2. **Tahap 3:** Push notifications (FCM), real-time chat, seller analytics
3. **Tahap 4:** PWA, multi-language, mobile app

**Butuh bantuan?** Buat issue di GitHub repo atau hubungi tim.

---

## 📝 CATATAN PENTING

1. **JANGAN COMMIT `.env`** - Sudah di `.gitignore`
2. **Backup `.env`** ke password manager (1Password, Bitwarden, dll)
3. **Rotate keys berkala** - Khususnya Midtrans Server Key, Firebase Service Account
4. **Monitor quota AI** - Set alert di Google Cloud Billing & Cloudflare Dashboard
5. **Test restore backup** - Jalankan `npm run backup:restore -- --confirm` ke project test secara berkala

---

*Dokumen ini bagian dari Propertika AI - Tahap 1 Production Setup*
*Last updated: 2026-11-17*