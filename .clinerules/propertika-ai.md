# Propertika AI — Aturan Wajib untuk Cline

Dokumen ini adalah aturan permanen project. Baca juga `README.md` dan
`docs/PROPERTIKA-AI-MODUL-RULES.docx` sebelum mengubah kode.

## 1. Identitas project

- **Nama:** Propertika AI — marketplace properti berbahasa Indonesia + AI Studio
  (deskripsi properti, room makeover, desain lahan, renovasi, simulator furnitur) +
  kalkulator KPR + dashboard penjual/admin.
- **Lokasi:** `D:\IVAN\Projects\propertika-ai` (repo GitHub `icamandamart-source/propertika-ai`).
- **Stack:** Node.js >= 20, TypeScript (strict), React 19, Vite 8, Tailwind CSS 4,
  React Router 7, Express 4, Firebase (Auth + Firestore), Firebase Admin SDK,
  Vitest, Playwright, esbuild.
- **Arsitektur:** SPA React di `src/` + server Express di `server.ts` (API + serve `dist/` +
  fallback SPA). Logika backend modular di `server/`.
- **Firebase project aktif:** `homique-d18f8`, Firestore database **`(default)`**.
  - Web config client ada di `.env` (`VITE_FIREBASE_*`) dan fallback
    `firebase-applet-config.json`.
  - **JANGAN** memakai `smooth-icon-clkcn` (project AI Studio lama, managed, kosong).
  - Jangan menyentuh project/folder lain di `D:\IVAN\Projects`.
- **Admin Firestore:** koleksi `admins/{uid}`. Admin saat ini:
  `vj7bqRqq2VXw10qXGOpaMjMW94V2` (`ic.amandamart@gmail.com`).

## 2. Perintah penting

| Perintah | Kegunaan |
| --- | --- |
| `npm run dev` | Development: `tsx server.ts --dev` (Express + Vite middleware), port 3000. |
| `npm run build` | `tsc --noEmit` + `vite build` + bundle `server.ts` -> `server.js`. |
| `npm start` | Jalankan hasil build (`node server.js`). |
| `npm run typecheck` | Cek TypeScript saja. |
| `npm test` | Unit test Vitest (harus lulus sebelum commit). |
| `npm run test:rules` | Uji `firestore.rules` dengan emulator (butuh Java 21). |
| `npm run test:e2e` | Uji asap Playwright (menjalankan dev server otomatis). |
| `npm run verify` | Cek `.env` + health endpoint lokal. |
| `npm run verify:online` | Cek `.env` + tes kredensial asli (Gemini/Cloudinary/Firebase Admin). |
| `npm run rules:deploy` | Deploy `firestore.rules` via Service Account (Firebase Rules API). |
| `npm run admin:create -- --uid <UID> --email <email>` | Buat/refresh dokumen `admins/{uid}`. |
| `npm run backup` / `npm run backup:restore` | Backup/pulihkan Firestore (restore dry-run kecuali `--confirm`). |
| `npm run midtrans:simulate` | Simulasi webhook Midtrans ke server lokal. |

**Sebelum commit:** jalankan minimal `npm run typecheck` dan `npm test`
(tambah `npm run test:e2e` bila mengubah UI/rute). Setelah mengubah
`firestore.rules`, jalankan `npm run test:rules` lalu `npm run rules:deploy`.

## 3. Aturan keamanan (WAJIB)

- **JANGAN** commit `.env`, `.env.local`, `service-account*.json`,
  `*firebase-adminsdk*.json`, `backups/*.json`, `uploads/`, `dist/`, `server.js`.
  File-file itu sudah ada di `.gitignore`.
- Kunci rahasia (`GEMINI_API_KEY`, `CLOUDINARY_API_SECRET`, `MIDTRANS_SERVER_KEY`,
  `FIREBASE_SERVICE_ACCOUNT`, `CLOUDFLARE_API_TOKEN`, API secret) **hanya boleh di server**.
  Jangan pernah menaruhnya di kode client / variabel `VITE_*` / log / pesan error.
- `VITE_*` di-bake ke bundle saat build — anggap publik. Yang boleh `VITE_`: konfigurasi
  Firebase web, `VITE_DATA_BACKEND`, `VITE_GOOGLE_MAPS_API_KEY`,
  `VITE_FIREBASE_APP_CHECK_SITE_KEY`.
- `.env.local` menang atas `.env`. Urutan load di server: `.env.local` lalu `.env`.
- `FIREBASE_SERVICE_ACCOUNT` ditulis dalam SATU baris JSON; escape newline private key
  sebagai `\u000a` (agar cocok dengan `JSON.parse` server maupun script verify/create-admin).
- Jangan log token, password, `Authorization`, atau isi service account (logger sudah
  menyamarkan; jangan di-bypass).
- Semua endpoint AI/upload/order/payment butuh **Firebase ID token**
  (`Authorization: Bearer <idToken>`); App Check (`X-Firebase-AppCheck`) diwajibkan bila
  `APP_CHECK_REQUIRED=true`.

## 4. Aturan pembayaran & pesanan (KRITIS)

- **Harga, diskon, ongkir, voucher, total, dan stok dihitung ulang di server**
  (`server/order-core.ts` + `POST /api/orders`), bukan dari data klien.
- `orders` **tidak boleh** di-create langsung dari client (ditolak `firestore.rules`);
  hanya Admin SDK di server.
- **Pembayaran online (Midtrans Snap) hanya boleh ditandai lunas oleh webhook server**
  (`POST /api/payments/midtrans/webhook`) setelah verifikasi signature SHA512
  (`order_id + status_code + gross_amount + ServerKey`) dan pencocokan `gross_amount`.
  - **JANGAN** menandai lunas dari query string (`?payment=finish`, `status_code=200`).
  - **JANGAN** membuat Snap payment dengan `total` dari body klien / fallback direct payment.
  - **JANGAN** menambahkan simulasi "lunas lokal" di halaman order untuk mode Firestore.
- Pembeli hanya boleh mengubah pesanan COD menjadi `dikemas`; pesanan online hanya
  berubah status lewat webhook/server. Pembatalan mengembalikan stok.
- Aturan transisi status ada di `firestore.rules`; jangan dilonggarkan tanpa test.

## 5. Aturan Firestore & rules

- Koleksi: `users`, `listings`, `inquiries`, `orders`, `reviews`, `platform`
  (`platform/main` untuk voucher, banner, kategori, override listing), `admins`,
  `aiUsage` (hanya Admin SDK).
- Saat menambah koleksi/field baru: update tipe di `src/types.ts`, update
  `firestore.rules`, tambah test di `tests/firestore-rules.test.ts`,
  lalu `npm run test:rules` dan `npm run rules:deploy`.
- Jangan menurunkan validasi kepemilikan (`ownerId`, `authorUid`, `buyerUid`,
  `listingId`, `orderId`, `createdAt`) atau membuka akses tulis publik.
- Ulasan hanya boleh dibuat pembeli dengan pesanan `selesai` yang memuat listing terkait.

## 6. Modul & tanggung jawab file

- `server.ts` — server Express: health, upload, AI endpoints, orders, payments, webhook,
  serve `uploads/` + `dist/`, fallback SPA, logging, graceful shutdown.
- `server/admin.ts` — inisialisasi Firebase Admin (service account / ADC / emulator).
- `server/orders.ts`, `server/order-core.ts` — pembuatan/impor pesanan server-side.
- `server/payments.ts`, `server/payment-core.ts` — Midtrans Snap + webhook.
- `server/quota.ts`, `server/rate-limit.ts` — kuota AI (Firestore/memory) + rate limit IP.
- `server/log.ts` — structured logging JSON + `X-Request-Id`.
- `server/backup-core.ts` — encode/decode nilai Firestore untuk backup.
- `firestore.rules` — aturan keamanan Firestore.
- `src/App.tsx` — daftar rute + guard (`ProtectedRoute`, `AdminRoute`).
- `src/pages/*` — satu halaman per file (rute utama ada di dokumen Word / README).
- `src/components/*` — komponen UI (ImageUploader, GalleryUploader, ListingForm, AIImageTool, dll).
- `src/lib/store.ts` — state global per akun (localStorage + sinkron Firestore).
- `src/lib/firestore.ts` — sinkronisasi katalog/akun/pesanan/ulasan/platform ke Firestore.
- `src/lib/auth.tsx` — AuthProvider, login/daftar/reset password, pesan error Indonesia.
- `src/lib/ai.ts`, `src/lib/image.ts`, `src/lib/storage.ts`, `src/lib/orders-api.ts`,
  `src/lib/payments-api.ts`, `src/lib/api-client.ts` — pemanggil API + kompresi gambar.
- `src/lib/marketplace.ts`, `rab.ts`, `format.ts`, `geo.ts` — logika murni (diuji Vitest).
- `scripts/*` — verify-setup, create-admin, deploy-rules (SA), backup/restore, deploy ps1/sh.
- `tests/*` — unit test Vitest; `e2e/smoke.spec.ts` — Playwright.

## 7. Aturan AI & upload

- Endpoint AI: `/api/generate-description`, `/api/generate-image`, `/api/analyze-image`
  — wajib Firebase ID token, kena rate limit IP + kuota per akun
  (`AI_MINUTE_LIMIT=15/menit`, `AI_DAY_LIMIT=100/hari`), backend kuota Firestore.
- Provider gambar: Cloudflare Workers AI bila `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`
  ada; selain itu Gemini (`gemini-3.1-flash-image`, butuh billing). Teks: Gemini
  `gemini-3.1-flash-lite` dengan fallback + fallback template offline.
- Upload foto: browser kompresi dulu (`compressImage`) lalu `POST /api/upload` dengan
  Firebase ID token; server simpan ke Cloudinary (bila 3 kredensial `CLOUDINARY_*` valid)
  atau disk lokal `uploads/`. Cloudinary ditandatangani server (`sha1`), folder `propertika`.
- Jangan menaruh API key AI di client.

## 8. Konvensi kode

- TypeScript strict; hindari `any` baru. Pertahankan gaya kode sekitarnya.
- Semua teks UI & pesan error dalam **Bahasa Indonesia**; format uang/tanggal pakai
  `src/lib/format.ts` (`formatRupiah`, `formatDate`).
- Halaman terproteksi: user biasa via `ProtectedRoute`; halaman admin
  (`/admin`) via `AdminRoute` + `admins/{uid}`; dashboard penjual butuh role seller.
- Jangan memecah rute/komponen yang sudah stabil tanpa alasan; jangan hapus fitur/tes
  yang ada. Perubahan kecil & terfokus, jelaskan di commit (bahasa Indonesia/Inggris bebas).
- Jangan commit artefak build (`dist/`, `server.js`) atau file upload pengguna.
- Jika menambah env var: update `.env.example`, `README.md`, dan bila perlu
  `scripts/verify-setup.mjs` (jangan pernah commit nilai rahasia).

## 9. Deploy & produksi

- Project Firebase: `homique-d18f8`; rules di-deploy dengan `npm run rules:deploy`
  (memakai Service Account di `.env`, bukan `firebase deploy` CLI — akun CLI di mesin ini
  tidak punya akses ke project homique).
- `VITE_*` harus di-set SEBELUM `npm run build` (nilainya masuk ke bundle).
- Hosting (Railway/Render/VPS): build `npm ci && npm run build`, start `npm start`,
  set semua env produksi: `APP_URL=https://domain-anda`, `MIDTRANS_IS_PRODUCTION=true`,
  `MIDTRANS_SERVER_KEY` produksi, `APP_CHECK_REQUIRED=true`, `AI_QUOTA_BACKEND=firestore`,
  `FIREBASE_SERVICE_ACCOUNT`, `GEMINI_API_KEY`, `CLOUDINARY_*`.
- Daftarkan webhook Midtrans: `https://domain-anda/api/payments/midtrans/webhook`.
- Tambahkan domain produksi ke Authorized domains Firebase Auth + reCAPTCHA Enterprise
  (App Check), lalu enforce App Check di Console bila siap.
- Foto Cloudinary: cloud name `bv4lt7bw`; API key bernama `homique` wajib role
  **Master Admin** di Product Environment agar bisa upload.
- Backup Firestore rutin (`npm run backup`, retensi 14 file) dan simpan salinan di luar mesin.

## 10. Larangan cepat

- ❌ Memalsukan status pembayaran/pesanan dari client.
- ❌ Mengizinkan client menulis `orders`/`aiUsage`/`admins` langsung.
- ❌ Menaruh rahasia di `VITE_*`, kode client, atau commit git.
- ❌ Menggunakan project `smooth-icon-clkcn` atau akun service account project lain.
- ❌ Mengubah `firestore.rules` tanpa test emulator + deploy.
- ❌ Commit `.env`, backup JSON, service account JSON, folder `uploads/`.
