#!/usr/bin/env node
/**
 * Buat/refresh dokumen admin pertama di Firestore: admins/{uid}
 *
 * Pemakaian:
 *   node scripts/create-admin.mjs --uid <UID> --email <email>
 *   node scripts/create-admin.mjs            (memakai ADMIN_UID / ADMIN_EMAIL dari .env)
 *
 * Butuh FIREBASE_SERVICE_ACCOUNT (JSON satu baris) di .env / .env.local.
 * Script ini juga bisa memverifikasi database yang dipakai aplikasi.
 */
import { config } from 'dotenv';
// Samakan urutan dengan server.ts: .env.local menang atas .env.
config({ path: '.env.local', quiet: true });
config({ path: '.env', quiet: true });

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function fail(message) {
  console.error(`\n❌ ${message}\n`);
  process.exitCode = 1;
}

const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();

if (!rawServiceAccount) {
  fail(
    'FIREBASE_SERVICE_ACCOUNT belum diisi di .env.\n' +
      '   Isi dulu: Firebase Console → Project Settings → Service accounts →\n' +
      '   Generate new private key, lalu escape dengan:\n' +
      '   .\\scripts\\escape-service-account.ps1 -InputFile <file.json> -OutputFile sa.txt',
  );
  process.exit();
}

let serviceAccount;
try {
  const unescaped = rawServiceAccount.replace(/\\n/g, '\n');
  serviceAccount = JSON.parse(unescaped);
} catch (error) {
  fail(
    `FIREBASE_SERVICE_ACCOUNT bukan JSON yang valid: ${error.message}\n` +
      '   Pastikan seluruh JSON ada dalam SATU baris (newline diubah menjadi \\n).',
  );
  process.exit();
}

const uid = (arg('uid') ?? process.env.ADMIN_UID ?? '').trim();
const email = (arg('email') ?? process.env.ADMIN_EMAIL ?? '').trim();

// Cegah kesalahan yang mahal: service account dari project lain akan menulis
// admin ke project yang salah (pernah terjadi: homique vs propertika).
const expectedProject = process.env.VITE_FIREBASE_PROJECT_ID?.trim();
if (expectedProject && serviceAccount.project_id !== expectedProject && !process.argv.includes('--allow-project-mismatch')) {
  fail(
    `Service account milik project "${serviceAccount.project_id}", ` +
      `tetapi aplikasi memakai "${expectedProject}".\n` +
      '   Admin TIDAK dibuat supaya tidak masuk ke project yang salah.\n' +
      '   Generate private key dari project yang benar:\n' +
      `   https://console.firebase.google.com/project/${expectedProject}/settings/serviceaccounts/adminsdk`,
  );
  process.exit();
}

if (!uid || !email) {
  fail(
    'UID dan email admin wajib diisi.\n' +
      '   Cara pakai: node scripts/create-admin.mjs --uid <UID> --email <email>\n' +
      '   UID bisa dilihat di Firebase Console → Authentication → Users.',
  );
  process.exit();
}

try {
  const { initializeApp, cert, getApps } = await import('firebase-admin/app');
  const { getFirestore, FieldValue } = await import('firebase-admin/firestore');

  if (!getApps().length) {
    initializeApp({ credential: cert(serviceAccount) });
  }

  // Ikuti VITE_FIREBASE_FIRESTORE_DB supaya sama dengan database yang dipakai web.
  const databaseId = process.env.VITE_FIREBASE_FIRESTORE_DB?.trim();
  const db = databaseId ? getFirestore(undefined, databaseId) : getFirestore();

  console.log(`\n📦 Project  : ${serviceAccount.project_id}`);
  console.log(`🗄️  Database : ${databaseId || '(default)'}`);
  console.log(`👤 Admin    : ${email}`);
  console.log(`🔑 UID      : ${uid}\n`);

  await db.doc(`admins/${uid}`).set(
    {
      email,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  const saved = await db.doc(`admins/${uid}`).get();
  const data = saved.data() ?? {};
  console.log('✅ Dokumen admins/' + uid + ' tersimpan.');
  console.log('   email     :', data.email);
  console.log('   createdAt :', data.createdAt ? 'ada' : '-');

  // Ringkas koleksi root agar mudah memastikan database-nya benar.
  const collections = await db.listCollections();
  console.log(
    '\n📚 Koleksi di database ini:',
    collections.length ? collections.map((c) => c.id).join(', ') : '(kosong)',
  );
  console.log('\n🎉 Selesai. Login ulang di aplikasi lalu buka /admin.\n');
} catch (error) {
  fail(`Gagal membuat admin: ${error?.message ?? error}`);
}
