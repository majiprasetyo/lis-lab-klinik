// Membuat akun admin, atau mengganti password akun yang sudah ada.
// Pemakaian:  node scripts/buat-admin.mjs email@contoh.com [password]
// Tanpa password, dibuatkan password sementara yang wajib diganti saat login pertama.
import { closeDb, createUser, db, randomPassword, setUserPassword } from "lis-platform/core";
import { ensureInit } from "lis-platform/http";

const [email, given] = process.argv.slice(2);
if (!email) {
  console.error("Pemakaian: node scripts/buat-admin.mjs email@contoh.com [password]");
  process.exit(1);
}
await ensureInit();
const password = given || randomPassword();
const { rows } = await db().query(`SELECT data FROM "e_User" WHERE lower(data->>'email') = lower($1)`, [email]);
if (rows[0]) {
  await setUserPassword(email, password);
  await db().query(`UPDATE "e_User" SET data = data || '{"role":"admin"}'::jsonb WHERE id = $1`, [rows[0].data.id]);
  console.log(`Password akun ${email} diganti dan dijadikan admin.`);
} else {
  await createUser({ email, password, role: "admin", lab_role: "admin", mustChange: !given });
  console.log(`Akun admin ${email} dibuat.`);
}
if (!given) console.log(`Password sementara: ${password}`);
await closeDb();
