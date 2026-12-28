#!/usr/bin/env node
/**
 * Deploy firestore.rules memakai kredensial FIREBASE_SERVICE_ACCOUNT lewat
 * Firebase Rules API. Alternatif untuk `firebase deploy` saat akun CLI tidak
 * punya akses ke project (misalnya project milik akun lain).
 *
 * Pemakaian: npm run rules:deploy
 */
import { readFileSync } from 'node:fs';
import { config } from 'dotenv';
// Samakan urutan dengan server.ts: .env.local menang atas .env.
config({ path: '.env.local', quiet: true });
config({ path: '.env', quiet: true });

function fail(message) {
  console.error(`\n❌ ${message}\n`);
  process.exit(1);
}

const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
if (!rawServiceAccount) {
  fail('FIREBASE_SERVICE_ACCOUNT belum diisi di .env / .env.local.');
}

let serviceAccount;
try {
  serviceAccount = JSON.parse(rawServiceAccount);
} catch (error) {
  fail(`FIREBASE_SERVICE_ACCOUNT bukan JSON yang valid: ${error.message}`);
}

const projectId = serviceAccount.project_id;
const expectedProject = process.env.VITE_FIREBASE_PROJECT_ID?.trim();
if (expectedProject && projectId !== expectedProject && !process.argv.includes('--allow-project-mismatch')) {
  fail(
    `Service account milik project "${projectId}", sedangkan aplikasi memakai "${expectedProject}". ` +
      'Rules TIDAK di-deploy supaya tidak masuk ke project yang salah.',
  );
}

let rules;
try {
  rules = readFileSync('firestore.rules', 'utf8');
} catch (error) {
  fail(`Tidak bisa membaca firestore.rules: ${error.message}`);
}

const { cert } = await import('firebase-admin/app');
let accessToken;
try {
  const credential = cert(serviceAccount);
  const token = await credential.getAccessToken();
  accessToken = token.access_token;
} catch (error) {
  fail(`Gagal mendapat token dari service account: ${error?.message ?? error}`);
}

const base = `https://firebaserules.googleapis.com/v1/projects/${projectId}`;
const headers = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };

const createResponse = await fetch(`${base}/rulesets`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    source: { files: [{ name: 'firestore.rules', content: rules }] },
  }),
});
const created = await createResponse.json().catch(() => ({}));
if (!createResponse.ok) {
  fail(`Gagal membuat ruleset: ${created?.error?.message ?? `HTTP ${createResponse.status}`}`);
}

const releaseName = `projects/${projectId}/releases/cloud.firestore`;
const patchResponse = await fetch(`${base}/releases/cloud.firestore`, {
  method: 'PATCH',
  headers,
  body: JSON.stringify({ release: { name: releaseName, rulesetName: created.name } }),
});
const patched = await patchResponse.json().catch(() => ({}));
if (!patchResponse.ok) {
  fail(`Gagal merilis ruleset: ${patched?.error?.message ?? `HTTP ${patchResponse.status}`}`);
}

console.log(`\n✅ firestore.rules ter-deploy ke project ${projectId}`);
console.log(`   release : ${patched.name ?? releaseName}`);
console.log(`   ruleset : ${created.name}\n`);
