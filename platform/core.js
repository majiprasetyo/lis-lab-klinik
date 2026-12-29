// Inti platform pengganti Base44: database (PostgreSQL), aturan akses (RLS), login, dan penyimpanan berkas.
// Dipakai bersama oleh server Node (server/index.mjs), oleh kode server aplikasi (lewat lis-platform/sdk),
// dan oleh skrip impor data. Satu proses = satu instance modul ini.
import { AsyncLocalStorage } from "node:async_hooks";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { SqlBuilder, badQuery, matches, orderExpr, filterLonggar, whereExpr } from "./query.js";

// ── Konfigurasi ──────────────────────────────────────────────────────────────
const env = (k, d) => (process.env[k] === undefined || process.env[k] === "" ? d : process.env[k]);
export const config = {
  get databaseUrl() { return env("DATABASE_URL", "postgres://postgres@localhost:5432/lis"); },
  get jwtSecret() {
    const s = env("JWT_SECRET");
    if (!s || s.length < 32) throw new Error("JWT_SECRET wajib diisi (minimal 32 karakter) di file .env");
    return s;
  },
  get dataDir() { return path.resolve(env("DATA_DIR", "./data")); },
  get schemaDir() { return path.resolve(env("SCHEMA_DIR", "./base44/entities")); },
  get tokenTtlHours() { return Number(env("TOKEN_TTL_HOURS", "168")); },
  get allowRegister() { return env("ALLOW_REGISTER", "false") === "true"; },
  get maxUploadMb() { return Number(env("MAX_UPLOAD_MB", "20")); },
  // Integrasi mesin (bridge alat lab) lewat /api/entities: kunci API tetap + akun LIS yang dipakai.
  get bridgeApiKey() { return env("BRIDGE_API_KEY", ""); },
  get bridgeUserEmail() { return env("BRIDGE_USER_EMAIL", ""); },
  // Impor order dari e-Labkesda (userscript di browser petugas) lewat /api/impor-elabkesda.
  get imporElabkesdaKey() { return env("IMPOR_ELABKESDA_KEY", ""); },
  get imporElabkesdaEmail() { return env("IMPOR_ELABKESDA_EMAIL", ""); },
  // Sinkronisasi SKM ke Mutu Fasyankes Kemenkes (userscript di browser petugas) lewat /api/ekspor-mutufasyankes.
  get mutufasyankesSyncKey() { return env("MUTUFASYANKES_SYNC_KEY", ""); },
  get mutufasyankesSyncEmail() { return env("MUTUFASYANKES_SYNC_EMAIL", ""); },
};

export class PlatformError extends Error {
  constructor(message, status = 400, extra = {}) {
    super(message);
    this.status = status;
    this.data = { detail: message, message, ...extra };
  }
}
const notFound = (what = "Data") => new PlatformError(`${what} tidak ditemukan`, 404);
const forbidden = (msg = "Anda tidak memiliki akses untuk tindakan ini") => new PlatformError(msg, 403);
const unauthorized = () => new PlatformError("Silakan login terlebih dahulu", 401);

// ── Database ────────────────────────────────────────────────────────────────
let pool;
export function db() {
  if (!pool) {
    pool = new pg.Pool({ connectionString: config.databaseUrl, max: Number(env("PG_POOL_MAX", "10")) });
    pool.on("error", (e) => console.error("[db] koneksi idle error:", e.message));
  }
  return pool;
}

const transaksiAktif = new AsyncLocalStorage();

/** Transaksi yang sedang berjalan pada alur pemanggilan ini (undefined bila tidak ada). */
function trxKini() {
  const t = transaksiAktif.getStore();
  return t?.buka ? t : undefined;
}

/** Satu koneksi hanya bisa mengerjakan satu perintah: antrekan supaya SAVEPOINT tidak saling tumpang. */
function antre(trx, kerja) {
  const giliran = trx.ekor.then(kerja);
  trx.ekor = giliran.catch(() => {});
  return giliran;
}

/** Kueri tunggal: ikut transaksi yang berjalan, selain itu lewat pool. */
function kueri(sql, params) {
  const trx = trxKini();
  return trx ? antre(trx, () => trx.client.query(sql, params)) : db().query(sql, params);
}

/** Pinjam satu koneksi, jalankan BEGIN … COMMIT, dan batalkan semuanya bila ada yang gagal. */
async function denganKoneksi(kerja) {
  const client = await db().connect();
  let rusak;
  // Tanpa pendengar ini, koneksi yang putus saat dipinjam menjatuhkan seluruh proses server.
  const saatRusak = (e) => { rusak = e; };
  client.on("error", saatRusak);
  try {
    await client.query("BEGIN");
    const hasil = await kerja(client);
    // Bila ada kueri gagal yang galatnya ditelan, PostgreSQL menjawab COMMIT dengan ROLLBACK.
    const akhir = await client.query("COMMIT");
    if (akhir.command !== "COMMIT") throw new PlatformError("Penyimpanan dibatalkan. Silakan coba lagi.", 500);
    return hasil;
  } catch (e) {
    await client.query("ROLLBACK").catch((g) => { rusak = rusak || g; });
    throw e;
  } finally {
    client.removeListener("error", saatRusak);
    client.release(rusak);
  }
}

/** Beberapa perintah tulis yang harus utuh; di dalam transaksi memakai SAVEPOINT. */
async function blokTulis(kerja) {
  const trx = trxKini();
  if (!trx) return denganKoneksi(kerja);
  return antre(trx, async () => {
    await trx.client.query("SAVEPOINT blok");
    try {
      const hasil = await kerja(trx.client);
      await trx.client.query("RELEASE SAVEPOINT blok");
      return hasil;
    } catch (e) {
      await trx.client.query("ROLLBACK TO SAVEPOINT blok").catch(() => {});
      throw e;
    }
  });
}

/**
 * Jalankan `fn` sebagai satu kesatuan: semua entitas yang ditulis di dalamnya tersimpan semua, atau
 * tidak sama sekali. Transaksi di dalam transaksi ikut transaksi luar.
 * Jangan memanggil layanan luar (PCare, SatuSehat) di dalamnya: hasilnya tidak bisa dibatalkan.
 */
export async function transaksi(fn) {
  if (trxKini()) return fn();
  return denganKoneksi(async (client) => {
    const trx = { client, ekor: Promise.resolve(), buka: true };
    try {
      return await transaksiAktif.run(trx, fn);
    } finally {
      trx.buka = false;
      await trx.ekor;
    }
  });
}

export async function closeDb() {
  if (pool) await pool.end();
  pool = undefined;
}

// ── Skema entitas (dibaca dari base44/entities/*.jsonc) ─────────────────────
let schemas;
function stripJsonc(text) {
  // Hapus komentar // dan /* */ di luar string.
  let out = "", inStr = false, esc = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (inStr) { out += c; if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; out += c; continue; }
    if (c === "/" && n === "/") { while (i < text.length && text[i] !== "\n") i++; out += "\n"; continue; }
    if (c === "/" && n === "*") { i += 2; while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++; i++; continue; }
    out += c;
  }
  return out.replace(/,(\s*[}\]])/g, "$1");
}

export function getSchemas() {
  if (!schemas) {
    schemas = new Map();
    const dir = config.schemaDir;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".jsonc") || x.endsWith(".json"))) {
      const s = JSON.parse(stripJsonc(fs.readFileSync(path.join(dir, f), "utf8")));
      schemas.set(s.name || f.replace(/\.jsonc?$/, ""), s);
    }
    if (!schemas.has("User")) schemas.set("User", { name: "User", properties: {} });
  }
  return schemas;
}

function schemaOf(name) {
  if (typeof name !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,62}$/.test(name)) throw notFound(`Entitas ${name}`);
  const s = getSchemas().get(name);
  if (!s) throw notFound(`Entitas ${name}`);
  return s;
}

const table = (name) => `"e_${name}"`;
const ready = new Set();

/**
 * Indeks pengurutan. Bentuknya harus sama persis dengan orderExpr() di query.js (termasuk NULLS dan
 * id), kalau tidak PostgreSQL menyisir seluruh tabel. Dibaca maju = terbaru dulu, mundur = terlama
 * dulu. Indeks lama "_jb" (tanpa NULLS/id) tidak pernah terpakai untuk mengurutkan, jadi dihapus.
 */
async function buatIndeksUrut(client, name, suffix, field) {
  await client.query(
    `CREATE INDEX IF NOT EXISTS "e_${name}_${suffix}_urut" ON ${table(name)} ((data->'${field}') DESC NULLS LAST, id DESC)`
  );
  await client.query(`DROP INDEX IF EXISTS "e_${name}_${suffix}_jb"`);
}

async function ensureTable(name, client = db()) {
  if (ready.has(name)) return;
  await client.query(`CREATE TABLE IF NOT EXISTS ${table(name)} (id text PRIMARY KEY, data jsonb NOT NULL)`);
  await client.query(`CREATE INDEX IF NOT EXISTS "e_${name}_created" ON ${table(name)} ((data->>'created_date'))`);
  await buatIndeksUrut(client, name, "created", "created_date");
  await client.query(`CREATE INDEX IF NOT EXISTS "e_${name}_data_gin" ON ${table(name)} USING GIN (data jsonb_path_ops)`);
  ready.add(name);
}

// Indeks teks untuk filter rentang tanggal dan pencarian awalan (regex ^).
const HOT_INDEXES = [
  ["Order", "tgl_order_txt", `(((data->>'tgl_order') COLLATE "C"))`],
  ["Order", "no_lab_txt", `(((data->>'no_lab') COLLATE "C"))`],
  ["Patient", "no_rm_txt", `(((data->>'no_rm') COLLATE "C"))`],
  ["Payment", "no_kwitansi_txt", `(((data->>'no_kwitansi') COLLATE "C"))`],
  ["Payment", "waktu_bayar_txt", `(((data->>'waktu_bayar') COLLATE "C"))`],
  ["TagihanInstansi", "nomor_txt", `(((data->>'nomor') COLLATE "C"))`],
  ["AuditLog", "waktu_txt", `(((data->>'waktu') COLLATE "C"))`],
  ["InstrumentLog", "tanggal_txt", `(((data->>'tanggal') COLLATE "C"))`],
  ["QcRun", "tanggal_txt", `(((data->>'tanggal') COLLATE "C"))`],
  ["Result", "waktu_hasil_txt", `(((data->>'waktu_hasil') COLLATE "C"))`],
];

// Kolom yang sering dipakai mengurutkan daftar (sort: "-tgl_order", "nama", ...).
const SORT_INDEXES = [
  ["Order", "tgl_permintaan"],
  ["Order", "tgl_order"],
  ["Order", "no_lab"],
  ["Patient", "no_rm"],
  ["Patient", "nama"],
  ["Patient", "updated_date"],
  ["Payment", "no_kwitansi"],
  ["Payment", "waktu_bayar"],
  ["TagihanInstansi", "nomor"],
  ["AuditLog", "waktu"],
  ["InstrumentLog", "tanggal"],
  ["QcRun", "waktu"],
  ["Result", "waktu_hasil"],
];

// Indeks unik parsial (hanya baris aktif yang nomornya terisi) sebagai jaring pengaman
// tingkat database terhadap nomor ganda. Gagal jika data lama sudah duplikat → log saja.
const UNIQUE_ACTIVE_INDEXES = [
  ["Order", "no_lab"],
  ["Patient", "no_rm"],
  ["Payment", "no_kwitansi"],
  ["TagihanInstansi", "nomor"],
  ["RiwayatLama", "kunci_impor"],
];

export async function initDatabase() {
  const c = db();
  await c.query(`CREATE TABLE IF NOT EXISTS auth_password (
    user_id text PRIMARY KEY, hash text NOT NULL, version int NOT NULL DEFAULT 1,
    must_change boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now())`);
  await c.query(`CREATE TABLE IF NOT EXISTS file_object (
    key text PRIMARY KEY, name text, mime text, size bigint, created_by text, created_at timestamptz NOT NULL DEFAULT now())`);
  const schemaMap = getSchemas();
  for (const name of schemaMap.keys()) await ensureTable(name);
  await c.query(`CREATE UNIQUE INDEX IF NOT EXISTS "e_User_email" ON "e_User" (lower(data->>'email'))`);
  for (const [entity, suffix, expr] of HOT_INDEXES) {
    if (!schemaMap.has(entity)) continue;
    await c.query(`CREATE INDEX IF NOT EXISTS "e_${entity}_${suffix}" ON ${table(entity)} ${expr}`);
  }
  for (const [entity, field] of SORT_INDEXES) {
    if (schemaMap.has(entity)) await buatIndeksUrut(c, entity, field, field);
  }
  for (const [entity, field] of UNIQUE_ACTIVE_INDEXES) {
    if (!schemaMap.has(entity)) continue;
    try {
      await c.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS "e_${entity}_${field}_uniq" ON ${table(entity)} ((data->>'${field}')) ` +
          `WHERE (data->>'${field}') IS NOT NULL AND (data->>'${field}') <> '' AND (data->>'is_deleted') IS DISTINCT FROM 'true'`
      );
    } catch (e) {
      console.warn(`[db] indeks unik ${entity}.${field} dilewati (${e.message})`);
    }
  }
}

// ── ID & waktu ──────────────────────────────────────────────────────────────
// 24 karakter heksadesimal seperti ID Base44 (timestamp + acak), agar ID lama dan baru bentuknya sama.
export function newId() {
  const ts = Math.floor(Date.now() / 1000).toString(16).padStart(8, "0");
  return ts + crypto.randomBytes(8).toString("hex");
}
export const nowIso = () => new Date().toISOString();

// ── Aturan akses (RLS) ──────────────────────────────────────────────────────
// Hasil evaluasi: true (boleh semua), false (tidak boleh), atau objek filter (boleh untuk record yang cocok).
function userValue(user, key) {
  const k = key.startsWith("data.") ? key.slice(5) : key;
  return user?.[k];
}

function fillTemplates(value, user) {
  if (typeof value === "string") {
    return value.replace(/\{\{\s*user\.([\w.]+)\s*\}\}/g, (_, k) => String(userValue(user, k) ?? ""));
  }
  if (Array.isArray(value)) return value.map((v) => fillTemplates(v, user));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fillTemplates(v, user)]));
  return value;
}

function userMatches(user, cond) {
  return Object.entries(cond || {}).every(([k, v]) => {
    const actual = userValue(user, k);
    v = fillTemplates(v, user);
    if (v && typeof v === "object" && !Array.isArray(v)) {
      if ("$in" in v) return (v.$in || []).includes(actual);
      if ("$ne" in v) return actual !== v.$ne;
      if ("$eq" in v) return actual === v.$eq;
    }
    return actual === v;
  });
}

function orResults(list) {
  if (list.some((r) => r === true)) return true;
  const qs = list.filter((r) => r && r !== true);
  return qs.length ? (qs.length === 1 ? qs[0] : { $or: qs }) : false;
}
function andResults(list) {
  if (list.some((r) => r === false)) return false;
  const qs = list.filter((r) => r !== true);
  return qs.length ? (qs.length === 1 ? qs[0] : { $and: qs }) : true;
}

function evalRule(rule, user) {
  if (rule === undefined || rule === null || rule === true) return true;
  if (rule === false) return false;
  const parts = [];
  for (const [k, v] of Object.entries(rule)) {
    if (k === "$or") parts.push(orResults((v || []).map((r) => evalRule(r, user))));
    else if (k === "$and") parts.push(andResults((v || []).map((r) => evalRule(r, user))));
    else if (k === "user_condition") parts.push(userMatches(user, v));
    else {
      // Syarat pada record, mis. {"data.status": "berlaku"} atau {"created_by": "{{user.email}}"}.
      const field = k.startsWith("data.") ? k.slice(5) : k;
      parts.push({ [field]: fillTemplates(v, user) });
    }
  }
  return andResults(parts);
}

/** Aturan akses entitas untuk operasi tertentu. Pengguna anonim tidak pernah lolos. */
function access(ctx, entity, op) {
  if (ctx.service) return true;
  if (!ctx.user) return false;
  if (entity === "User") {
    if (ctx.user.role === "admin") return true;
    if (op === "read" || op === "update") return { id: ctx.user.id };
    return false;
  }
  const rls = schemaOf(entity).rls;
  if (!rls) return true;
  return evalRule(rls[op], ctx.user);
}

function checkFieldRules(ctx, entity, data, op) {
  if (ctx.service) return;
  const props = schemaOf(entity).properties || {};
  for (const key of Object.keys(data || {})) {
    const rule = props[key]?.rls?.[op];
    if (rule && evalRule(rule, ctx.user) !== true) throw forbidden(`Anda tidak boleh mengubah kolom "${props[key].title || key}"`);
  }
  if (entity === "User" && ctx.user?.role !== "admin") {
    for (const key of ["role", "email"]) if (key in (data || {})) throw forbidden(`Anda tidak boleh mengubah kolom "${key}"`);
  }
}

// ── Operasi entitas ─────────────────────────────────────────────────────────
const SYSTEM_FIELDS = ["id", "created_date", "updated_date", "created_by", "created_by_id"];

function applyDefaults(entity, data) {
  const props = schemaOf(entity).properties || {};
  const out = { ...data };
  for (const [k, p] of Object.entries(props)) {
    if (out[k] === undefined && p && Object.prototype.hasOwnProperty.call(p, "default")) out[k] = structuredClone(p.default);
  }
  return out;
}

function clean(data) {
  const out = {};
  for (const [k, v] of Object.entries(data || {})) if (!SYSTEM_FIELDS.includes(k) && v !== undefined) out[k] = v;
  return JSON.parse(JSON.stringify(out));
}

function project(record, fields) {
  if (!fields) return record;
  const list = Array.isArray(fields) ? fields : String(fields).split(",").map((s) => s.trim()).filter(Boolean);
  if (!list.length) return record;
  const out = { id: record.id };
  for (const f of list) if (f in record) out[f] = record[f];
  return out;
}

function combine(query, rule) {
  if (rule === true) return query || {};
  const q = query && Object.keys(query).length ? query : null;
  return q ? { $and: [q, rule] } : rule;
}

async function selectRows(entity, query, { sort, limit, skip } = {}) {
  await ensureTable(entity);
  const b = new SqlBuilder();
  const where = whereExpr(b, query);
  const order = orderExpr(b, sort);
  const lim = Math.min(Math.max(Number(limit) || 5000, 1), 10000);
  const off = Math.max(Number(skip) || 0, 0);
  // Dengan LIMIT, PostgreSQL bisa salah pilih: menyusuri seluruh indeks pengurutan demi segelintir
  // baris yang cocok. OFFSET 0 menahannya, jadi filter yang menyempit disaring dulu, baru diurutkan.
  const sumber = filterLonggar(query)
    ? `${table(entity)} WHERE ${where}`
    : `(SELECT id, data FROM ${table(entity)} WHERE ${where} OFFSET 0) t`;
  const sql = `SELECT data FROM ${sumber} ORDER BY ${order} LIMIT ${lim + 1} OFFSET ${off}`;
  try {
    const { rows } = await kueri(sql, b.params);
    return { rows: rows.slice(0, lim).map((r) => r.data), more: rows.length > lim, lim, off };
  } catch (e) {
    if (e.code === "2201B") throw badQuery("Pola pencarian (regex) tidak valid");
    throw e;
  }
}

function encodeCursor(o) { return Buffer.from(JSON.stringify(o)).toString("base64url"); }
function decodeCursor(c) {
  try { return JSON.parse(Buffer.from(String(c), "base64url").toString()); } catch { throw badQuery("Cursor tidak valid"); }
}

async function readPage(ctx, entity, options, query) {
  const rule = access(ctx, entity, "read");
  if (rule === false) throw forbidden();
  let state = { q: query || {}, sort: options.sort, limit: options.limit || 100, skip: 0, fields: options.fields, distinct: options.distinct };
  if (options.cursor) state = decodeCursor(options.cursor);
  const limit = Math.min(Number(state.limit) || 100, 5000);
  if (state.distinct !== undefined) {
    const { rows } = await selectRows(entity, combine(state.q, rule), { sort: state.distinct, limit: 10000 });
    const seen = new Map();
    for (const r of rows) {
      const v = r[state.distinct];
      for (const x of Array.isArray(v) ? v : [v]) if (x !== undefined && x !== null) seen.set(JSON.stringify(x), x);
    }
    const all = [...seen.values()].sort((a, b) => (a > b ? 1 : a < b ? -1 : 0));
    const items = all.slice(state.skip, state.skip + limit);
    const has_more = state.skip + limit < all.length;
    return { items, has_more, next_cursor: has_more ? encodeCursor({ ...state, skip: state.skip + limit }) : null };
  }
  const { rows, more } = await selectRows(entity, combine(state.q, rule), { sort: state.sort, limit, skip: state.skip });
  return {
    items: rows.map((r) => project(r, state.fields)),
    has_more: more,
    next_cursor: more ? encodeCursor({ ...state, skip: state.skip + limit }) : null,
  };
}

async function readArray(ctx, entity, query, sort, limit, skip, fields) {
  const rule = access(ctx, entity, "read");
  if (rule === false) throw forbidden();
  const { rows } = await selectRows(entity, combine(query, rule), { sort, limit: limit || 5000, skip });
  return rows.map((r) => project(r, fields));
}

async function fetchOne(entity, id) {
  await ensureTable(entity);
  const { rows } = await kueri(`SELECT data FROM ${table(entity)} WHERE id = $1`, [String(id)]);
  return rows[0]?.data || null;
}

function allowedOn(rule, record) {
  return rule === true || (rule !== false && matches(record, rule));
}

export function entityHandler(ctx, entity) {
  schemaOf(entity);
  return {
    async list(sort, limit, skip, fields) {
      if (sort && typeof sort === "object") return readPage(ctx, entity, sort);
      return readArray(ctx, entity, {}, sort, limit, skip, fields);
    },
    async filter(query, sort, limit, skip, fields) {
      if (sort && typeof sort === "object") return readPage(ctx, entity, sort, query);
      return readArray(ctx, entity, query, sort, limit, skip, fields);
    },
    async get(id) {
      const rec = await fetchOne(entity, id);
      if (!rec || !allowedOn(access(ctx, entity, "read"), rec)) throw notFound();
      return rec;
    },
    async count(query) {
      const rule = access(ctx, entity, "read");
      if (rule === false) throw forbidden();
      await ensureTable(entity);
      const b = new SqlBuilder();
      const { rows } = await kueri(`SELECT count(*)::int AS n FROM ${table(entity)} WHERE ${whereExpr(b, combine(query, rule))}`, b.params);
      return rows[0].n;
    },
    async create(data) {
      return (await this.bulkCreate([data]))[0];
    },
    async bulkCreate(list) {
      if (!Array.isArray(list)) throw badQuery("bulkCreate membutuhkan array");
      const rule = access(ctx, entity, "create");
      if (rule === false) throw forbidden();
      await ensureTable(entity);
      return blokTulis(async (client) => {
        const out = [];
        for (const item of list) {
          checkFieldRules(ctx, entity, item, "create");
          const t = nowIso();
          const rec = {
            ...applyDefaults(entity, clean(item)),
            id: newId(),
            created_date: t,
            updated_date: t,
            created_by: ctx.user?.email ?? null,
            created_by_id: ctx.user?.id ?? null,
          };
          if (!allowedOn(rule, rec)) throw forbidden();
          await client.query(`INSERT INTO ${table(entity)} (id, data) VALUES ($1, $2::jsonb)`, [rec.id, JSON.stringify(rec)]);
          out.push(rec);
        }
        return out;
      }).catch((e) => {
        if (e.code === "23505") throw new PlatformError("Data dengan nilai unik yang sama sudah ada", 409);
        throw e;
      });
    },
    async update(id, data) {
      return (await this.bulkUpdate([{ ...(data || {}), id }]))[0];
    },
    async bulkUpdate(list) {
      if (!Array.isArray(list)) throw badQuery("bulkUpdate membutuhkan array");
      const rule = access(ctx, entity, "update");
      if (rule === false) throw forbidden();
      await ensureTable(entity);
      return blokTulis(async (client) => {
        const out = [];
        for (const item of list) {
          const { id, ...rest } = item || {};
          const patch = clean(rest);
          checkFieldRules(ctx, entity, patch, "update");
          const { rows } = await client.query(`SELECT data FROM ${table(entity)} WHERE id = $1 FOR UPDATE`, [String(id)]);
          const old = rows[0]?.data;
          if (!old || !allowedOn(rule, old)) throw notFound();
          const rec = { ...old, ...patch, updated_date: nowIso() };
          await client.query(`UPDATE ${table(entity)} SET data = $2::jsonb WHERE id = $1`, [String(id), JSON.stringify(rec)]);
          out.push(rec);
        }
        return out;
      });
    },
    async updateMany(query, update) {
      const rule = access(ctx, entity, "update");
      if (rule === false) throw forbidden();
      const rows = await readArray({ ...ctx, service: true }, entity, combine(query, rule), "-created_date", 10000);
      const set = update?.$set || (update && !Object.keys(update).some((k) => k.startsWith("$")) ? update : {});
      const items = rows.map((r) => {
        const patch = { ...set };
        for (const [k, v] of Object.entries(update?.$inc || {})) patch[k] = (Number(r[k]) || 0) + Number(v);
        for (const k of Object.keys(update?.$unset || {})) patch[k] = null;
        return { id: r.id, ...patch };
      });
      if (items.length) await this.bulkUpdate(items);
      return { updated: items.length, has_more: false };
    },
    async delete(id) {
      const rule = access(ctx, entity, "delete");
      if (rule === false) throw forbidden();
      const rec = await fetchOne(entity, id);
      if (!rec || !allowedOn(rule, rec)) throw notFound();
      await kueri(`DELETE FROM ${table(entity)} WHERE id = $1`, [String(id)]);
      if (entity === "User") await kueri(`DELETE FROM auth_password WHERE user_id = $1`, [String(id)]);
      return { success: true, id: rec.id };
    },
    async deleteMany(query) {
      const rule = access(ctx, entity, "delete");
      if (rule === false) throw forbidden();
      await ensureTable(entity);
      const b = new SqlBuilder();
      const res = await kueri(`DELETE FROM ${table(entity)} WHERE ${whereExpr(b, combine(query, rule))}`, b.params);
      return { deleted: res.rowCount };
    },
    async upsert(records, { key } = {}) {
      const out = [];
      for (const r of Array.isArray(records) ? records : [records]) {
        const [found] = await readArray(ctx, entity, { [key]: r[key] }, undefined, 1);
        out.push(found ? await this.update(found.id, r) : await this.create(r));
      }
      return out;
    },
    subscribe() {
      // Realtime tidak dipakai aplikasi ini; disediakan agar pemanggilan tidak error.
      return () => {};
    },
  };
}

export function entitiesProxy(ctx) {
  return new Proxy({}, {
    get(_, name) {
      if (typeof name !== "string" || name === "then" || name.startsWith("_")) return undefined;
      return entityHandler(ctx, name);
    },
  });
}

// ── Password & token ────────────────────────────────────────────────────────
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}
function verifyPassword(password, stored) {
  const [alg, saltHex, hashHex] = String(stored || "").split("$");
  if (alg !== "scrypt") return false;
  const hash = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), 64, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(hash, Buffer.from(hashHex, "hex"));
}

function validatePassword(pw) {
  if (typeof pw !== "string" || pw.length < 8) throw new PlatformError("Password minimal 8 karakter", 400);
}

const b64u = (b) => Buffer.from(b).toString("base64url");
function sign(payload) {
  const head = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", config.jwtSecret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}
function verifyToken(token) {
  const [head, body, sig] = String(token || "").split(".");
  if (!head || !body || !sig) return null;
  const expect = crypto.createHmac("sha256", config.jwtSecret).update(`${head}.${body}`).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString());
    if (!p.exp || p.exp * 1000 < Date.now()) return null;
    return p;
  } catch {
    return null;
  }
}

// ── Petugas aktif (akun bersama per komputer) ───────────────────────────────
// PIN staf disimpan sebagai hash scrypt. Setelah PIN cocok, server memberi token bertanda tangan
// (typ "petugas") yang terikat ke akun login; browser mengirimnya di header `x-lis-petugas`.
const PETUGAS_TTL_JAM = 12;
export const hashPin = (pin) => hashPassword(String(pin));
export const cocokPin = (pin, stored) => {
  try {
    return verifyPassword(String(pin), stored);
  } catch {
    return false;
  }
};
export function tandaPetugas({ userId, staff }) {
  const now = Math.floor(Date.now() / 1000);
  return sign({
    typ: "petugas", u: userId, s: staff.id, n: String(staff.nama || ""), nip: String(staff.nip || ""),
    iat: now, exp: now + PETUGAS_TTL_JAM * 3600,
  });
}
/** Isi token petugas bila sah dan milik akun `userId`; selain itu null. */
export function bacaPetugas(token, userId) {
  if (!token || !userId) return null;
  const p = verifyToken(token);
  if (!p || p.typ !== "petugas" || p.u !== userId || !p.s) return null;
  return { staff_id: p.s, nama: p.n, nip: p.nip || "", sejak: new Date(p.iat * 1000).toISOString() };
}

export function randomPassword() {
  // Mudah dibacakan: tanpa huruf/angka yang mirip (0/O, 1/l).
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(10);
  return Array.from(bytes, (x) => abc[x % abc.length]).join("");
}

async function findUserByEmail(email) {
  await ensureTable("User");
  const { rows } = await db().query(`SELECT data FROM "e_User" WHERE lower(data->>'email') = lower($1)`, [String(email || "").trim()]);
  return rows[0]?.data || null;
}

async function issueToken(user) {
  const { rows } = await db().query(`SELECT version FROM auth_password WHERE user_id = $1`, [user.id]);
  const now = Math.floor(Date.now() / 1000);
  return sign({ sub: user.id, email: user.email, pv: rows[0]?.version ?? 0, iat: now, exp: now + config.tokenTtlHours * 3600 });
}

/** Pengguna dari token Bearer, atau null. */
export async function userFromToken(token) {
  const p = verifyToken(token);
  if (!p || p.typ) return null; // token petugas bukan token login
  const user = await fetchOne("User", p.sub);
  if (!user || user.disabled) return null;
  const { rows } = await db().query(`SELECT version FROM auth_password WHERE user_id = $1`, [user.id]);
  if ((rows[0]?.version ?? 0) !== p.pv) return null; // password sudah diganti → token lama tidak berlaku
  return user;
}

/**
 * Pengguna untuk integrasi mesin (bridge alat lab): kunci API tetap (BRIDGE_API_KEY) dari header
 * `Authorization: Bearer <kunci>` atau `api_key: <kunci>`, dipetakan ke akun BRIDGE_USER_EMAIL.
 * Mengembalikan null bila fitur tidak aktif; melempar 401 bila kunci salah. Aturan akses akun
 * tersebut tetap berlaku. Cabut akses: kosongkan/ganti BRIDGE_API_KEY atau nonaktifkan akunnya.
 */
export async function userFromApiKey(request, ip = "") {
  const key = config.bridgeApiKey;
  const email = config.bridgeUserEmail;
  if (!key || !email) return null;
  if (key.length < 32) throw new Error("BRIDGE_API_KEY minimal 32 karakter (buat dengan: openssl rand -hex 32)");
  const given = tokenFromRequest(request) || request?.headers?.get?.("api_key") || "";
  const digest = (s) => crypto.createHash("sha256").update(String(s)).digest();
  if (!given || !crypto.timingSafeEqual(digest(given), digest(key))) {
    throttle(`apikey|${ip}`);
    throw new PlatformError("Kunci API tidak valid", 401);
  }
  const user = await findUserByEmail(email);
  if (!user || user.disabled) throw new PlatformError("Akun bridge tidak ditemukan atau nonaktif", 403);
  return user;
}

/**
 * Pengguna untuk impor order e-Labkesda: kunci tetap IMPOR_ELABKESDA_KEY (header
 * `Authorization: Bearer <kunci>`) dipetakan ke akun IMPOR_ELABKESDA_EMAIL (peran Pendaftaran).
 * null bila fitur tidak aktif; 401 bila kunci salah.
 */
export async function userFromImporKey(request, ip = "") {
  const key = config.imporElabkesdaKey;
  const email = config.imporElabkesdaEmail;
  if (!key || !email) return null;
  if (key.length < 32) throw new Error("IMPOR_ELABKESDA_KEY minimal 32 karakter (buat dengan: openssl rand -hex 32)");
  const given = tokenFromRequest(request) || "";
  const digest = (s) => crypto.createHash("sha256").update(String(s)).digest();
  if (!given || !crypto.timingSafeEqual(digest(given), digest(key))) {
    throttle(`imporkey|${ip}`);
    throw new PlatformError("Kunci impor tidak valid", 401);
  }
  const user = await findUserByEmail(email);
  if (!user || user.disabled) throw new PlatformError("Akun impor e-Labkesda tidak ditemukan atau nonaktif", 403);
  return user;
}

/**
 * Pengguna untuk sinkronisasi SKM ke Mutu Fasyankes Kemenkes: kunci tetap MUTUFASYANKES_SYNC_KEY
 * (header `Authorization: Bearer <kunci>`) dipetakan ke akun MUTUFASYANKES_SYNC_EMAIL (peran Mutu/Admin).
 * null bila fitur tidak aktif; 401 bila kunci salah.
 */
export async function userFromMutuFasyankesKey(request, ip = "") {
  const key = config.mutufasyankesSyncKey;
  const email = config.mutufasyankesSyncEmail;
  if (!key || !email) return null;
  if (key.length < 32) throw new Error("MUTUFASYANKES_SYNC_KEY minimal 32 karakter (buat dengan: openssl rand -hex 32)");
  const given = tokenFromRequest(request) || "";
  const digest = (s) => crypto.createHash("sha256").update(String(s)).digest();
  if (!given || !crypto.timingSafeEqual(digest(given), digest(key))) {
    throttle(`mfsynckey|${ip}`);
    throw new PlatformError("Kunci sinkron Mutu Fasyankes tidak valid", 401);
  }
  const user = await findUserByEmail(email);
  if (!user || user.disabled) throw new PlatformError("Akun sinkron Mutu Fasyankes tidak ditemukan atau nonaktif", 403);
  return user;
}

export function tokenFromRequest(request) {
  const h = request?.headers?.get?.("authorization") || "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1].trim() : null;
}

// Batas percobaan login sederhana (per alamat IP + email), di memori.
const attempts = new Map();
function throttle(key) {
  const now = Date.now();
  const list = (attempts.get(key) || []).filter((t) => now - t < 15 * 60 * 1000);
  if (list.length >= 10) throw new PlatformError("Terlalu banyak percobaan login. Coba lagi 15 menit lagi.", 429);
  list.push(now);
  attempts.set(key, list);
}

export async function login(email, password, ip = "") {
  throttle(`${ip}|${String(email).toLowerCase()}`);
  const user = await findUserByEmail(email);
  const { rows } = user ? await db().query(`SELECT hash, must_change FROM auth_password WHERE user_id = $1`, [user.id]) : { rows: [] };
  if (!user || !rows[0] || !verifyPassword(String(password || ""), rows[0].hash) || user.disabled) {
    throw new PlatformError("Email atau password salah", 401);
  }
  attempts.delete(`${ip}|${String(email).toLowerCase()}`);
  return { access_token: await issueToken(user), user, must_change_password: rows[0].must_change };
}

async function setPassword(userId, password, mustChange, client = db()) {
  validatePassword(password);
  await client.query(
    `INSERT INTO auth_password (user_id, hash, version, must_change) VALUES ($1, $2, 1, $3)
     ON CONFLICT (user_id) DO UPDATE SET hash = EXCLUDED.hash, version = auth_password.version + 1,
       must_change = EXCLUDED.must_change, updated_at = now()`,
    [userId, hashPassword(password), !!mustChange],
  );
}

/** Membuat akun. Akun pertama di database otomatis menjadi admin. */
export async function createUser({ email, password, full_name = "", role = "user", lab_role, mustChange = false }) {
  email = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new PlatformError("Format email tidak valid", 400);
  if (await findUserByEmail(email)) throw new PlatformError("Email sudah terdaftar", 409);
  validatePassword(password);
  await ensureTable("User");
  const { rows } = await db().query(`SELECT count(*)::int AS n FROM "e_User"`);
  const t = nowIso();
  const user = {
    id: newId(), email, full_name, role: rows[0].n === 0 ? "admin" : role,
    ...(lab_role ? { lab_role } : {}), created_date: t, updated_date: t, created_by: null,
  };
  await db().query(`INSERT INTO "e_User" (id, data) VALUES ($1, $2::jsonb)`, [user.id, JSON.stringify(user)]);
  await setPassword(user.id, password, mustChange);
  return user;
}

export async function register({ email, password, full_name }) {
  const { rows } = await db().query(`SELECT count(*)::int AS n FROM "e_User"`);
  if (!config.allowRegister && rows[0].n > 0) {
    throw new PlatformError("Pendaftaran mandiri ditutup. Minta admin laboratorium membuatkan akun.", 403);
  }
  const user = await createUser({ email, password, full_name });
  return { access_token: await issueToken(user), user };
}

export async function changePassword(user, currentPassword, newPassword) {
  if (!user) throw unauthorized();
  const { rows } = await db().query(`SELECT hash FROM auth_password WHERE user_id = $1`, [user.id]);
  if (!rows[0] || !verifyPassword(String(currentPassword || ""), rows[0].hash)) throw new PlatformError("Password lama salah", 400);
  await setPassword(user.id, newPassword, false);
  return { access_token: await issueToken(user) };
}

export async function passwordStatus(user) {
  if (!user) return { must_change: false };
  const { rows } = await db().query(`SELECT must_change FROM auth_password WHERE user_id = $1`, [user.id]);
  return { must_change: !!rows[0]?.must_change };
}

/** Dipakai admin: membuat akun dengan password sementara (pengganti undangan email Base44). */
export async function inviteUser(email, role = "user", extra = {}) {
  const temporary_password = randomPassword();
  const user = await createUser({ email, password: temporary_password, role, mustChange: true, ...extra });
  return { user, email: user.email, temporary_password };
}

export async function resetUserPassword(userId) {
  const user = await fetchOne("User", userId);
  if (!user) throw notFound("Pengguna");
  const temporary_password = randomPassword();
  await setPassword(user.id, temporary_password, true);
  return { email: user.email, temporary_password };
}

export async function setUserPassword(email, password) {
  const user = await findUserByEmail(email);
  if (!user) throw notFound("Pengguna");
  await setPassword(user.id, password, false);
  return user;
}

// ── Berkas privat ───────────────────────────────────────────────────────────
const FILE_PREFIX = "lisfile://";
const MIME = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
  ".svg": "image/svg+xml", ".pdf": "application/pdf", ".txt": "text/plain; charset=utf-8", ".csv": "text/csv",
  ".doc": "application/msword", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
export const mimeOf = (name) => MIME[path.extname(String(name)).toLowerCase()] || "application/octet-stream";

function safeName(name) {
  return String(name || "berkas").normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/^\.+/, "").slice(-80) || "berkas";
}

function keyPath(key) {
  if (!/^[\w./-]+$/.test(key) || key.includes("..")) throw badQuery("Kunci berkas tidak valid");
  return path.join(config.dataDir, "files", key);
}

export async function saveFile({ bytes, name, mime, user }) {
  if (bytes.byteLength > config.maxUploadMb * 1024 * 1024) throw new PlatformError(`Ukuran berkas melebihi ${config.maxUploadMb} MB`, 413);
  const d = new Date();
  const key = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomBytes(12).toString("hex")}-${safeName(name)}`;
  const file = keyPath(key);
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file, Buffer.from(bytes));
  await db().query(`INSERT INTO file_object (key, name, mime, size, created_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (key) DO NOTHING`,
    [key, name || null, mime || mimeOf(name), bytes.byteLength, user?.email || null]);
  return { file_uri: FILE_PREFIX + key };
}

export function signFileUrl(fileUri, expiresIn = 300) {
  if (typeof fileUri !== "string" || !fileUri.startsWith(FILE_PREFIX)) throw badQuery("file_uri tidak dikenal");
  const key = fileUri.slice(FILE_PREFIX.length);
  keyPath(key);
  const exp = Math.floor(Date.now() / 1000) + Math.min(Math.max(Number(expiresIn) || 300, 30), 7 * 24 * 3600);
  const sig = crypto.createHmac("sha256", config.jwtSecret).update(`file|${key}|${exp}`).digest("base64url");
  return { signed_url: `/api/_platform/files/get?k=${encodeURIComponent(key)}&e=${exp}&s=${sig}` };
}

export async function openSignedFile(params) {
  const key = String(params.get("k") || ""), exp = Number(params.get("e")), sig = String(params.get("s") || "");
  const expect = crypto.createHmac("sha256", config.jwtSecret).update(`file|${key}|${exp}`).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw forbidden("Tautan berkas tidak valid");
  if (exp * 1000 < Date.now()) throw forbidden("Tautan berkas sudah kedaluwarsa");
  const file = keyPath(key);
  const { rows } = await db().query(`SELECT name, mime FROM file_object WHERE key = $1`, [key]);
  const stat = await fsp.stat(file).catch(() => null);
  if (!stat) throw notFound("Berkas");
  return { file, size: stat.size, mime: rows[0]?.mime || mimeOf(key), name: rows[0]?.name || path.basename(key) };
}

/**
 * Ikon aplikasi (favicon): logo yang diunggah di Pengaturan. Di Base44 ikon tab disisipkan platform
 * dari logo aplikasi; di server sendiri /favicon.ico memakai logo ini. null bila belum ada logo.
 */
export async function openAppIcon() {
  await ensureTable("Setting");
  const { rows } = await db().query(
    `SELECT data->>'logo' AS logo FROM ${table("Setting")} WHERE data->>'logo' LIKE $1
     ORDER BY data->>'updated_date' DESC NULLS LAST LIMIT 1`,
    [FILE_PREFIX + "%"],
  );
  if (!rows[0]) return null;
  const key = rows[0].logo.slice(FILE_PREFIX.length);
  let file;
  try { file = keyPath(key); } catch { return null; }
  const stat = await fsp.stat(file).catch(() => null);
  if (!stat?.isFile()) return null;
  return { file, size: stat.size, mime: mimeOf(key) };
}

/** Impor: menyimpan berkas dengan kunci tertentu (dipakai skrip migrasi). */
export async function importFile(key, bytes, name) {
  const file = keyPath(key);
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file, Buffer.from(bytes));
  await db().query(`INSERT INTO file_object (key, name, mime, size) VALUES ($1,$2,$3,$4) ON CONFLICT (key) DO UPDATE SET size = EXCLUDED.size`,
    [key, name, mimeOf(name), bytes.byteLength]);
  return FILE_PREFIX + key;
}

/** Impor: menulis record apa adanya (ID dan tanggal asli dipertahankan). */
export async function importRecords(entity, records) {
  schemaOf(entity);
  await ensureTable(entity);
  for (const r of records) {
    await db().query(`INSERT INTO ${table(entity)} (id, data) VALUES ($1, $2::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
      [String(r.id), JSON.stringify(r)]);
  }
}

// ── Klien "Base44" di dalam proses server ───────────────────────────────────
export function createServerClient({ token = null, user, petugasToken = null } = {}) {
  let userPromise = user !== undefined ? Promise.resolve(user) : null;
  // Akun bersama: nama petugas aktif (dari PIN) menggantikan full_name agar tercatat sebagai pelaku.
  const denganPetugas = (u) => {
    const p = u && bacaPetugas(petugasToken, u.id);
    return p ? { ...u, akun_nama: u.full_name || "", full_name: p.nama, petugas: p } : u;
  };
  const resolveUser = () =>
    (userPromise ??= token ? userFromToken(token).then(denganPetugas) : Promise.resolve(null));
  // Entitas butuh pengguna yang sudah terselesaikan; bungkus agar setiap metode menunggu pengguna dulu.
  const entities = (service) =>
    new Proxy({}, {
      get(_, name) {
        if (typeof name !== "string" || name === "then" || name.startsWith("_")) return undefined;
        return new Proxy({}, {
          get(__, method) {
            if (typeof method !== "string" || method === "then") return undefined;
            if (method === "subscribe") return () => () => {};
            return async (...args) => {
              const u = await resolveUser();
              const h = entityHandler({ service, user: u }, name);
              if (typeof h[method] !== "function") throw new PlatformError(`Metode ${method} tidak tersedia`, 400);
              return h[method](...args);
            };
          },
        });
      },
    });

  const integrations = {
    Core: {
      async UploadPrivateFile({ file }) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        return saveFile({ bytes, name: file.name, mime: file.type, user: await resolveUser() });
      },
      async CreateFileSignedUrl({ file_uri, expires_in }) {
        return signFileUrl(file_uri, expires_in);
      },
    },
  };

  const auth = {
    async me() {
      const u = await resolveUser();
      if (!u) throw unauthorized();
      return u;
    },
    async isAuthenticated() { return !!(await resolveUser()); },
    async updateMe(data) {
      const u = await resolveUser();
      if (!u) throw unauthorized();
      return entityHandler({ user: u }, "User").update(u.id, data);
    },
  };

  return {
    auth,
    entities: entities(false),
    integrations,
    asServiceRole: {
      entities: entities(true),
      integrations,
      users: {
        inviteUser: (email, role = "user") => inviteUser(email, role),
        resetUserPassword: (userId) => resetUserPassword(userId),
      },
    },
  };
}
