#!/usr/bin/env node
/**
 * Verify Production Setup - Propertika AI
 * Jalankan setelah setup .env dan server berjalan: node scripts/verify-setup.mjs
 */

import { config } from 'dotenv';
// Samakan urutan dengan server.ts: .env.local menang atas .env.
config({ path: '.env.local', quiet: true });
config({ path: '.env', quiet: true });

// Port server yang diperiksa. Bisa dioverride: `--port 3100` atau env PORT.
function readArgValue(name) {
  const idx = process.argv.indexOf(name);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  const inline = process.argv.find((a) => a.startsWith(`${name}=`));
  return inline ? inline.slice(name.length + 1) : undefined;
}
const TARGET_PORT = Number(readArgValue('--port') ?? process.env.PORT ?? 3000);
const TARGET_URL = `http://localhost:${TARGET_PORT}`;

const REQUIRED_VARS = [
  // Firebase Client (minimal 3 wajib)
  { key: 'VITE_FIREBASE_API_KEY', desc: 'Firebase Web API Key' },
  { key: 'VITE_FIREBASE_AUTH_DOMAIN', desc: 'Firebase Auth Domain' },
  { key: 'VITE_FIREBASE_PROJECT_ID', desc: 'Firebase Project ID' },
  
  // Firebase Admin (wajib untuk orders, payments, quota, App Check)
  { key: 'FIREBASE_SERVICE_ACCOUNT', desc: 'Firebase Service Account JSON (escaped)' },
  // Alternative: GOOGLE_APPLICATION_CREDENTIALS
  
  // AI - Text (wajib untuk deskripsi properti)
  { key: 'GEMINI_API_KEY', desc: 'Google Gemini API Key' },
  
  // AI - Image (pilih salah satu: Cloudflare GRATIS atau Gemini butuh billing)
  { key: 'CLOUDFLARE_ACCOUNT_ID', desc: 'Cloudflare Account ID (untuk AI image gratis)', required: false },
  { key: 'CLOUDFLARE_API_TOKEN', desc: 'Cloudflare API Token (Workers AI)', required: false },
  
  // Storage (wajib untuk production persistent storage)
  { key: 'CLOUDINARY_CLOUD_NAME', desc: 'Cloudinary Cloud Name', required: false },
  { key: 'CLOUDINARY_API_KEY', desc: 'Cloudinary API Key', required: false },
  { key: 'CLOUDINARY_API_SECRET', desc: 'Cloudinary API Secret', required: false },
  
  // Payments (wajib untuk online payment)
  { key: 'MIDTRANS_SERVER_KEY', desc: 'Midtrans Server Key (Sandbox/Production)', required: false },
  { key: 'APP_URL', desc: 'Public App URL untuk webhook/redirect' },
];

const OPTIONAL_VARS = [
  { key: 'VITE_FIREBASE_APP_CHECK_SITE_KEY', desc: 'App Check reCAPTCHA Enterprise Site Key' },
  { key: 'VITE_FIREBASE_FIRESTORE_DB', desc: 'Firestore Database ID (optional)' },
  { key: 'VITE_DATA_BACKEND', desc: 'Data backend: local/firestore', default: 'firestore' },
  { key: 'AI_QUOTA_BACKEND', desc: 'AI quota backend: auto/memory/firestore', default: 'auto' },
  { key: 'APP_CHECK_REQUIRED', desc: 'Enforce App Check', default: 'false' },
  { key: 'MIDTRANS_IS_PRODUCTION', desc: 'Midtrans production mode', default: 'false' },
  { key: 'IMAGE_PROVIDER', desc: 'Image provider: auto/cloudflare/gemini', default: 'auto' },
  { key: 'STORAGE_DRIVER', desc: 'Storage driver: auto/cloudinary/local', default: 'auto' },
];

async function checkHealthEndpoint(baseUrl = TARGET_URL) {
  try {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { 'X-Request-Id': `verify-${Date.now()}` }
    });
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function checkEnvVars() {
  console.log('\n🔍 Checking Environment Variables...\n');
  
  let allRequiredOk = true;
  const missing = [];
  const present = [];
  
  for (const { key, desc, required = true } of REQUIRED_VARS) {
    const value = process.env[key];
    const isSet = value && value.trim().length > 0;
    
    if (isSet) {
      const preview = value.length > 30 ? value.slice(0, 30) + '...' : value;
      console.log(`  ✅ ${key} = ${preview}`);
      present.push(key);
    } else if (required) {
      console.log(`  ❌ ${key} (${desc}) - WAJIB`);
      missing.push(key);
      allRequiredOk = false;
    } else {
      console.log(`  ⚠️  ${key} (${desc}) - OPSIONAL (tidak diisi)`);
    }
  }
  
  console.log('\n📋 Optional Variables:');
  for (const { key, desc, default: def } of OPTIONAL_VARS) {
    const value = process.env[key];
    const isSet = value && value.trim().length > 0;
    if (isSet) {
      const preview = value.length > 30 ? value.slice(0, 30) + '...' : value;
      console.log(`  ✅ ${key} = ${preview}`);
    } else {
      console.log(`  ⚪ ${key} (${desc})${def ? ` [default: ${def}]` : ''}`);
    }
  }
  
  return { allRequiredOk, missing, present };
}

function validateServiceAccount() {
  const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!sa) return { valid: false, reason: 'FIREBASE_SERVICE_ACCOUNT tidak diisi' };
  
  try {
    // Coba parse (harus valid JSON setelah unescape)
    const unescaped = sa.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    const parsed = JSON.parse(unescaped);
    
    const requiredFields = ['type', 'project_id', 'private_key', 'client_email'];
    const missing = requiredFields.filter(f => !parsed[f]);
    
    if (missing.length > 0) {
      return { valid: false, reason: `Field hilang: ${missing.join(', ')}` };
    }
    
    if (parsed.type !== 'service_account') {
      return { valid: false, reason: 'type bukan service_account' };
    }
    
    return { 
      valid: true, 
      projectId: parsed.project_id,
      clientEmail: parsed.client_email 
    };
  } catch (e) {
    return { valid: false, reason: `JSON invalid: ${e.message}` };
  }
}

function validateMidtransKey() {
  const key = process.env.MIDTRANS_SERVER_KEY;
  if (!key) return { valid: false, reason: 'MIDTRANS_SERVER_KEY tidak diisi' };
  
  const isProd = process.env.MIDTRANS_IS_PRODUCTION === 'true';
  const expectedPrefix = isProd ? 'Mid-server-' : 'SB-Mid-server-';
  
  if (!key.startsWith(expectedPrefix)) {
    return { 
      valid: false, 
      reason: `Format salah untuk ${isProd ? 'Production' : 'Sandbox'}. Harus mulai dengan "${expectedPrefix}"` 
    };
  }
  
  return { valid: true, mode: isProd ? 'Production' : 'Sandbox' };
}

function validateCloudflare() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  
  if (!accountId || !apiToken) {
    return { valid: false, reason: 'CLOUDFLARE_ACCOUNT_ID atau CLOUDFLARE_API_TOKEN tidak diisi' };
  }
  
  // Basic format check
  if (accountId.length !== 32) {
    return { valid: false, reason: 'CLOUDFLARE_ACCOUNT_ID seharusnya 32 karakter hex' };
  }
  
  return { valid: true };
}

function validateCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  
  if (!cloudName || !apiKey || !apiSecret) {
    return { valid: false, reason: 'Satu atau lebih Cloudinary credential tidak diisi' };
  }
  
  return { valid: true };
}

/* --------------------------- Tes online (--online) --------------------------- */
// Panggilan jaringan sungguhan memakai kredensial yang ada di .env.
// Hanya dijalankan bila argumen --online diberikan.

async function testGemini() {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { skipped: true };
  const model = process.env.GEMINI_TEXT_MODEL?.trim() || 'gemini-3.1-flash-lite';
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: 'Balas satu kata: OK' }] }] }),
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ok: false, reason: `HTTP ${res.status} ${body.slice(0, 160)}` };
    }
    return { ok: true, model };
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

async function testCloudflareToken() {
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!token) return { skipped: true };
  try {
    const res = await fetch('https://api.cloudflare.com/client/v4/user/tokens/verify', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return { ok: false, reason: `HTTP ${res.status} ${data?.errors?.[0]?.message ?? ''}`.trim() };
    }
    return { ok: true, status: data?.result?.status ?? 'active' };
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

async function testCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return { skipped: true };
  try {
    const auth = Buffer.from(`${apiKey}:${apiSecret}`).toString('base64');
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/resources/image?max_results=1`,
      { headers: { Authorization: `Basic ${auth}` }, signal: AbortSignal.timeout(15000) },
    );
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      let hint = '';
      if (body.includes('cloud_name mismatch')) {
        hint = ' → CLOUDINARY_CLOUD_NAME salah (API key milik cloud lain). Salin "Cloud name" dari Cloudinary Console → Dashboard.';
      } else if (res.status === 401) {
        hint = ' → Cek CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET.';
      }
      return { ok: false, reason: `HTTP ${res.status} ${body.slice(0, 160)}${hint}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

async function testFirebaseAdmin() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) return { skipped: true };
  try {
    const serviceAccount = JSON.parse(raw.replace(/\\n/g, '\n'));
    const { initializeApp, cert, getApps } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    if (!getApps().length) initializeApp({ credential: cert(serviceAccount) });
    const databaseId = process.env.VITE_FIREBASE_FIRESTORE_DB?.trim();
    const db = databaseId ? getFirestore(undefined, databaseId) : getFirestore();
    const collections = await db.listCollections();
    const expectedProject = process.env.VITE_FIREBASE_PROJECT_ID?.trim();
    return {
      ok: true,
      projectId: serviceAccount.project_id,
      database: databaseId || '(default)',
      collections: collections.map((c) => c.id),
      projectMismatch: Boolean(expectedProject && expectedProject !== serviceAccount.project_id),
      expectedProject,
    };
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║       PROPERTIKA AI - Production Setup Verification          ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  
  // 1. Check env vars
  const envReport = checkEnvVars();
  let allRequiredOk = envReport.allRequiredOk;
  const missing = envReport.missing;
  
  // 2. Validate specific configs
  console.log('\n🔐 Validating Configurations...\n');
  
  const saCheck = validateServiceAccount();
  if (saCheck.valid) {
    console.log(`  ✅ Firebase Service Account: ${saCheck.projectId} (${saCheck.clientEmail})`);
  } else {
    console.log(`  ❌ Firebase Service Account: ${saCheck.reason}`);
    allRequiredOk = false;
  }
  
  const midtransCheck = validateMidtransKey();
  if (midtransCheck.valid) {
    console.log(`  ✅ Midtrans Server Key: ${midtransCheck.mode}`);
  } else {
    console.log(`  ⚠️  Midtrans Server Key: ${midtransCheck.reason}`);
  }
  
  const cfCheck = validateCloudflare();
  if (cfCheck.valid) {
    console.log(`  ✅ Cloudflare Workers AI: Configured`);
  } else {
    console.log(`  ⚠️  Cloudflare Workers AI: ${cfCheck.reason}`);
  }
  
  const cloudinaryCheck = validateCloudinary();
  if (cloudinaryCheck.valid) {
    console.log(`  ✅ Cloudinary: Configured`);
  } else {
    console.log(`  ⚠️  Cloudinary: ${cloudinaryCheck.reason}`);
  }

  // 2b. Tes online sungguhan (opt-in dengan --online)
  if (process.argv.includes('--online')) {
    console.log('\n🌐 Tes Online (memakai kredensial .env)...\n');

    const gemini = await testGemini();
    if (gemini.skipped) console.log('  ⚪ Gemini: dilewati (kunci kosong)');
    else if (gemini.ok) console.log(`  ✅ Gemini: terhubung (${gemini.model})`);
    else console.log(`  ❌ Gemini: ${gemini.reason}`);

    const cf = await testCloudflareToken();
    if (cf.skipped) console.log('  ⚪ Cloudflare: dilewati (token kosong)');
    else if (cf.ok) console.log(`  ✅ Cloudflare: token ${cf.status}`);
    else console.log(`  ❌ Cloudflare: ${cf.reason}`);

    const cdn = await testCloudinary();
    if (cdn.skipped) console.log('  ⚪ Cloudinary: dilewati (kredensial kosong)');
    else if (cdn.ok) console.log('  ✅ Cloudinary: kredensial valid');
    else console.log(`  ❌ Cloudinary: ${cdn.reason}`);

    const fb = await testFirebaseAdmin();
    if (fb.skipped) console.log('  ⚪ Firebase Admin: dilewati (service account kosong)');
    else if (fb.ok) {
      console.log(`  ✅ Firebase Admin: ${fb.projectId} / db ${fb.database}`);
      if (fb.projectMismatch) {
        console.log(`     ❌ PROJECT SALAH: aplikasi memakai "${fb.expectedProject}".`);
        console.log('        Generate service account dari project tersebut, bukan project lain.');
        allRequiredOk = false;
      }
      console.log(`     Koleksi: ${fb.collections.length ? fb.collections.join(', ') : '(kosong)'}`);
      if (!fb.collections.includes('admins')) {
        console.log('     ⚠️  Koleksi "admins" belum ada — jalankan: npm run admin:create -- --uid <UID> --email <email>');
      }
    } else {
      console.log(`  ❌ Firebase Admin: ${fb.reason}`);
      allRequiredOk = false;
    }
  }
  
  // 3. Health check (if server running)
  console.log(`\n🏥 Health Check (${TARGET_URL}/api/health)...\n`);
  const health = await checkHealthEndpoint();
  
  if (health.ok) {
    const d = health.data;
    if (!('aiEnabled' in d)) {
      console.log('  ⚠️  Port ini dipakai aplikasi LAIN (respons health bukan Propertika).');
      console.log('     Jalankan server Propertika di port lain, contoh: $env:PORT=3100; npm run dev');
      console.log('     Lalu periksa dengan: npm run verify -- --port 3100');
    } else {
    console.log(`  ✅ Server responding: ${d.status} v${d.version}`);
    console.log(`  📊 AI Enabled: ${d.aiEnabled} (text: ${d.textModel})`);
    console.log(`  🖼️  Image Provider: ${d.imageProvider} (${d.imageModel})`);
    console.log(`  💾 Storage: ${d.storageDriver}`);
    console.log(`  🛡️  App Check Required: ${d.appCheckRequired}`);
    console.log(`  📦 Quota Backend: ${d.quotaBackend}`);
    console.log(`  📦 Orders Server: ${d.ordersServerEnabled ? '✅ Ready' : '❌ Not Configured'}`);
    console.log(`  💳 Payments: ${d.paymentsEnabled ? '✅ Ready' : '❌ Not Configured'}`);
    
    // Warnings
    if (!d.ordersServerEnabled) {
      console.log('\n  ⚠️  PERINGATAN: Orders server disabled - butuh FIREBASE_SERVICE_ACCOUNT');
    }
    if (!d.paymentsEnabled) {
      console.log('  ⚠️  PERINGATAN: Payments disabled - butuh MIDTRANS_SERVER_KEY');
    }
    if (d.imageProvider === 'none') {
      console.log('  ⚠️  PERINGATAN: Image AI disabled - butuh Cloudflare atau Gemini + billing');
    }
    if (d.storageDriver === 'local') {
      console.log('  ⚠️  PERINGATAN: Local storage - foto tidak persist di cloud hosting');
    }
    }
  } else {
    console.log(`  ❌ Server tidak merespons di ${TARGET_URL}: ${health.error || `HTTP ${health.status}`}`);
    console.log('     Jalankan server dulu: npm run dev (atau npm start)');
  }
  
  // 4. Summary
  console.log('\n══════════════════════════════════════════════════════════════');
  console.log('📋 RINGKASAN');
  console.log('══════════════════════════════════════════════════════════════');
  
  if (allRequiredOk && health.ok && health.data.ordersServerEnabled && health.data.paymentsEnabled) {
    console.log('🎉 SEMUA SIAP UNTUK PRODUCTION!');
    console.log('');
    console.log('Next steps:');
    console.log('  1. Deploy firestore.rules: firebase deploy --only firestore:rules');
    console.log('  2. Deploy ke hosting (Railway/Render/VPS)');
    console.log('  3. Update Midtrans webhook URL ke domain production');
    console.log('  4. Set MIDTRANS_IS_PRODUCTION=true dan APP_CHECK_REQUIRED=true');
    process.exitCode = 0;
  } else {
    console.log('⚠️  MASIH ADA YANG HILANG:');
    if (!allRequiredOk) {
      console.log(`  - Environment variables wajib: ${missing.join(', ')}`);
    }
    if (health.ok) {
      if (!health.data.ordersServerEnabled) console.log('  - FIREBASE_SERVICE_ACCOUNT untuk orders/payments/quota');
      if (!health.data.paymentsEnabled) console.log('  - MIDTRANS_SERVER_KEY untuk pembayaran online');
      if (health.data.imageProvider === 'none') console.log('  - Cloudflare/Gemini untuk AI image');
      if (health.data.storageDriver === 'local') console.log('  - Cloudinary untuk persistent storage');
    } else {
      console.log('  - Server belum jalan (npm start)');
    }
    process.exitCode = 1;
  }
}

main().catch(console.error);