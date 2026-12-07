// Impor hasil ekspor Base44 (file lis-export-*.json dari tools/ekspor-base44.js) ke PostgreSQL.
// Pemakaian:  node scripts/import-data.mjs /data/lis-export-2026-12-10.json [--hapus-dulu]
//
// - ID, tanggal dibuat, dan pembuat record dipertahankan, jadi relasi antar-tabel tetap utuh.
// - Berkas (logo, foto alat, berkas staf, dokumen) disalin ke penyimpanan server dan rujukannya diganti.
// - Password tidak bisa diambil dari Base44: setiap akun diberi password sementara (dicetak di layar),
//   yang wajib diganti saat login pertama.
// - Aman dijalankan ulang: record dengan ID sama ditimpa. --hapus-dulu mengosongkan tabel data dulu.
import fs from "node:fs";
import { closeDb, db, getSchemas, importFile, importRecords, randomPassword } from "lis-platform/core";
import { ensureInit } from "lis-platform/http";

const [file, ...flags] = process.argv.slice(2);
if (!file) {
  console.error("Pemakaian: node scripts/import-data.mjs <file-ekspor.json> [--hapus-dulu]");
  process.exit(1);
}
const dump = JSON.parse(fs.readFileSync(file, "utf8"));
if (dump.format !== "lis-export-v1") {
  console.error("File ini bukan hasil tools/ekspor-base44.js (format lis-export-v1).");
  process.exit(1);
}

await ensureInit();
const schemas = getSchemas();

// Base44 menulis waktu tanpa zona ("2026-11-30T03:37:59.846000") padahal UTC → jadikan ISO dengan Z.
const isoUtc = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return v;
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(v)) return new Date(v).toISOString();
  return new Date(`${v.replace(/(\.\d{3})\d+$/, "$1")}Z`).toISOString();
};

// 1) Berkas
const petaBerkas = new Map();
for (const [uri, b] of Object.entries(dump.berkas || {})) {
  const bytes = Buffer.from(b.base64, "base64");
  const aman = String(b.nama || "berkas").replace(/[^\w.-]+/g, "_").slice(-80);
  const key = `impor/${Buffer.from(uri).toString("base64url").slice(-24)}-${aman}`;
  petaBerkas.set(uri, await importFile(key, bytes, b.nama || aman));
}
const gantiBerkas = (v) => {
  if (typeof v === "string") return petaBerkas.get(v) ?? v;
  if (Array.isArray(v)) return v.map(gantiBerkas);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, gantiBerkas(x)]));
  return v;
};
console.log(`Berkas disalin: ${petaBerkas.size}`);

// 2) Data
if (flags.includes("--hapus-dulu")) {
  for (const name of schemas.keys()) if (name !== "User") await db().query(`TRUNCATE "e_${name}"`);
  console.log("Tabel data dikosongkan (akun pengguna tidak disentuh).");
}

let total = 0;
for (const [name, rows] of Object.entries(dump.entitas || {})) {
  if (name === "User") continue;
  if (!schemas.has(name)) {
    console.warn(`Lewati ${name}: tidak ada di skema base44/entities`);
    continue;
  }
  const bersih = rows.map((r) => {
    const out = gantiBerkas({ ...r });
    for (const k of ["created_date", "updated_date"]) if (out[k]) out[k] = isoUtc(out[k]);
    delete out.is_sample;
    return out;
  });
  await importRecords(name, bersih);
  total += bersih.length;
  console.log(`✔ ${name}: ${bersih.length}`);
}

// 3) Pengguna
const akun = [];
for (const u of dump.entitas?.User || []) {
  const { rows } = await db().query(`SELECT 1 FROM "e_User" WHERE id = $1 OR lower(data->>'email') = lower($2)`, [u.id, u.email]);
  if (rows.length) {
    console.log(`  akun ${u.email} sudah ada, dilewati`);
    continue;
  }
  const rec = { ...u, created_date: isoUtc(u.created_date), updated_date: isoUtc(u.updated_date) };
  for (const k of ["_app_role", "app_id", "is_service", "is_verified", "collaborator_role", "force_password_reset"]) delete rec[k];
  await importRecords("User", [rec]);
  const pw = randomPassword();
  const { setUserPassword } = await import("lis-platform/core");
  await setUserPassword(u.email, pw);
  await db().query(`UPDATE auth_password SET must_change = true WHERE user_id = $1`, [u.id]);
  akun.push({ email: u.email, peran: u.lab_role || u.role, password_sementara: pw });
}

console.log(`\nSelesai: ${total} baris data, ${akun.length} akun baru.`);
if (akun.length) {
  console.log("\nPASSWORD SEMENTARA (bagikan ke masing-masing pengguna, wajib diganti saat login pertama):");
  console.table(akun);
}
if (dump.galat?.length) console.log("\nCatatan dari ekspor:", dump.galat);
await closeDb();
