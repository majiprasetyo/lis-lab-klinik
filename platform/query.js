// Penerjemah filter gaya MongoDB (yang dipakai SDK Base44) ke SQL PostgreSQL di atas kolom jsonb `data`.
// Setiap nilai dari pengguna masuk sebagai parameter ($1, $2, ...), tidak pernah disambung ke teks SQL.

export class SqlBuilder {
  constructor(startIndex = 0) {
    this.params = [];
    this.offset = startIndex;
  }
  p(value) {
    this.params.push(value);
    return `$${this.params.length + this.offset}`;
  }
}

function splitPath(field) {
  if (typeof field !== "string" || !field || field.length > 200) throw badQuery(`Nama field tidak valid: ${field}`);
  return field.split(".");
}

export function badQuery(message) {
  return Object.assign(new Error(message), { status: 400 });
}

const norm = (v) => (v instanceof Date ? v.toISOString() : v);

// Key top-level sederhana (hanya ASCII huruf/angka/garis bawah) aman disisipkan
// sebagai literal indeks agar perencana kueri PostgreSQL bisa memakai indeks B-tree/GIN.
const SIMPLE_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const isPrimitive = (v) =>
  typeof v === "string" || typeof v === "number" || typeof v === "boolean";

function pathExpr(b, field) {
  if (SIMPLE_KEY.test(field)) return `(data->'${field}')`;
  return `(data #> ${b.p(splitPath(field))}::text[])`;
}

function textExpr(b, field) {
  if (SIMPLE_KEY.test(field)) return `(data->>'${field}')`;
  return `(${pathExpr(b, field)} #>> '{}')`;
}

function eqExpr(b, field, value) {
  value = norm(value);
  if (value === null || value === undefined) {
    const P = pathExpr(b, field);
    return `(${P} IS NULL OR ${P} = 'null'::jsonb)`;
  }
  if (SIMPLE_KEY.test(field) && isPrimitive(value)) {
    const exact = b.p(JSON.stringify({ [field]: value }));
    const inArr = b.p(JSON.stringify({ [field]: [value] }));
    return `(data @> ${exact}::jsonb OR data @> ${inArr}::jsonb)`;
  }
  const P = pathExpr(b, field);
  const v = b.p(JSON.stringify(value));
  const arr = b.p(JSON.stringify([value]));
  return `COALESCE(${P} = ${v}::jsonb OR (jsonb_typeof(${P}) = 'array' AND ${P} @> ${arr}::jsonb), false)`;
}

const CMP = { $gt: ">", $gte: ">=", $lt: "<", $lte: "<=" };

function cmpExpr(b, field, op, value) {
  value = norm(value);
  if (typeof value === "number") {
    const P = pathExpr(b, field);
    return `(CASE WHEN jsonb_typeof(${P}) = 'number' THEN (${P})::numeric ${op} ${b.p(value)}::numeric ELSE false END)`;
  }
  if (typeof value === "string") {
    if (SIMPLE_KEY.test(field)) {
      return `(COALESCE(jsonb_typeof(data->'${field}') = 'string', false) AND (data->>'${field}') COLLATE "C" ${op} ${b.p(value)} COLLATE "C")`;
    }
    const P = pathExpr(b, field);
    return `(CASE WHEN jsonb_typeof(${P}) = 'string' THEN (${P} #>> '{}') COLLATE "C" ${op} ${b.p(value)} COLLATE "C" ELSE false END)`;
  }
  if (typeof value === "boolean") {
    const P = pathExpr(b, field);
    return `(CASE WHEN jsonb_typeof(${P}) = 'boolean' THEN (${P})::boolean ${op} ${b.p(value)}::boolean ELSE false END)`;
  }
  if (value === null || value === undefined) return "false";
  throw badQuery(`Perbandingan ${op} tidak mendukung nilai bertipe ${typeof value}`);
}

function regexExpr(b, field, pattern, options = "") {
  const src = pattern instanceof RegExp ? pattern.source : String(pattern);
  const flags = pattern instanceof RegExp ? pattern.flags : String(options || "");
  const op = flags.includes("i") ? "~*" : "~";
  if (SIMPLE_KEY.test(field)) {
    return `(COALESCE(jsonb_typeof(data->'${field}') = 'string', false) AND ${textExpr(b, field)} ${op} ${b.p(src)})`;
  }
  const P = pathExpr(b, field);
  return `(CASE WHEN jsonb_typeof(${P}) = 'string' THEN (${P} #>> '{}') ${op} ${b.p(src)} ELSE false END)`;
}

const isOperatorObject = (v) =>
  v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof RegExp) &&
  Object.keys(v).length > 0 && Object.keys(v).every((k) => k.startsWith("$"));

function fieldExpr(b, field, cond) {
  if (cond instanceof RegExp) return regexExpr(b, field, cond);
  if (!isOperatorObject(cond)) return eqExpr(b, field, cond);
  const parts = [];
  for (const [op, val] of Object.entries(cond)) {
    if (op === "$eq") parts.push(eqExpr(b, field, val));
    else if (op === "$ne") parts.push(`NOT (${eqExpr(b, field, val)})`);
    else if (op === "$in") {
      const list = Array.isArray(val) ? val : [val];
      parts.push(list.length ? `(${list.map((v) => (v instanceof RegExp ? regexExpr(b, field, v) : eqExpr(b, field, v))).join(" OR ")})` : "false");
    } else if (op === "$nin") {
      const list = Array.isArray(val) ? val : [val];
      if (list.length) parts.push(`NOT (${list.map((v) => eqExpr(b, field, v)).join(" OR ")})`);
    } else if (CMP[op]) parts.push(cmpExpr(b, field, CMP[op], val));
    else if (op === "$exists") {
      const P = pathExpr(b, field);
      parts.push(val ? `(${P} IS NOT NULL)` : `(${P} IS NULL)`);
    } else if (op === "$regex") parts.push(regexExpr(b, field, val, cond.$options));
    else if (op === "$options") continue;
    else if (op === "$not") parts.push(`NOT (${fieldExpr(b, field, val)})`);
    else if (op === "$size") {
      const P = pathExpr(b, field);
      parts.push(`(CASE WHEN jsonb_typeof(${P}) = 'array' THEN jsonb_array_length(${P}) = ${b.p(Number(val))}::int ELSE false END)`);
    } else if (op === "$all") {
      const P = pathExpr(b, field);
      parts.push(`COALESCE(${P} @> ${b.p(JSON.stringify(val || []))}::jsonb, false)`);
    } else throw badQuery(`Operator ${op} belum didukung`);
  }
  return parts.length ? `(${parts.join(" AND ")})` : "true";
}

/** Mengubah objek filter Mongo menjadi ekspresi SQL boolean. */
export function whereExpr(b, query) {
  if (!query || typeof query !== "object" || Array.isArray(query)) return "true";
  const parts = [];
  for (const [key, val] of Object.entries(query)) {
    if (key === "$or" || key === "$and" || key === "$nor") {
      const list = (Array.isArray(val) ? val : []).map((q) => whereExpr(b, q));
      if (key === "$and") parts.push(list.length ? `(${list.join(" AND ")})` : "true");
      else if (key === "$or") parts.push(list.length ? `(${list.join(" OR ")})` : "false");
      else parts.push(list.length ? `NOT (${list.join(" OR ")})` : "true");
    } else if (key.startsWith("$")) throw badQuery(`Operator ${key} belum didukung`);
    else parts.push(fieldExpr(b, key, val));
  }
  return parts.length ? `(${parts.join(" AND ")})` : "true";
}

/**
 * Benar bila filter nyaris tidak menyaring apa pun: kosong, atau hanya membuang data terhapus/batal.
 * Hanya untuk filter seperti ini indeks pengurutan menguntungkan (lihat selectRows di core.js).
 */
export function filterLonggar(query) {
  if (query === true || query == null) return true;
  if (typeof query !== "object" || Array.isArray(query)) return false;
  return Object.entries(query).every(([key, val]) => {
    if (key === "$and") return Array.isArray(val) && val.every(filterLonggar);
    if (key === "is_deleted") return val === false || (isOperatorObject(val) && Object.keys(val).length === 1 && val.$ne === true);
    if (key === "status") return isOperatorObject(val) && Object.keys(val).length === 1 && val.$ne === "batal";
    return false;
  });
}

/** "-created_date" atau "nama,-tgl" → ORDER BY. Default: terbaru dulu, seperti Base44. */
export function orderExpr(b, sort) {
  const spec = typeof sort === "string" && sort.trim() ? sort : "-created_date";
  const items = spec.split(",").map((s) => s.trim()).filter(Boolean);
  const out = items.map((item) => {
    const desc = item.startsWith("-");
    const field = item.replace(/^[-+]/, "");
    return `${pathExpr(b, field)} ${desc ? "DESC NULLS LAST" : "ASC NULLS FIRST"}`;
  });
  out.push(`id ${items[0]?.startsWith("-") ? "DESC" : "ASC"}`);
  return out.join(", ");
}

// ── Pencocokan di JavaScript (untuk memeriksa satu record terhadap aturan akses) ──

function getPath(obj, field) {
  return field.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function eqJs(actual, expected) {
  expected = norm(expected);
  if (expected === null || expected === undefined) return actual === null || actual === undefined;
  if (Array.isArray(actual) && !Array.isArray(expected)) return actual.some((a) => eqJs(a, expected));
  return JSON.stringify(actual) === JSON.stringify(expected);
}

export function matches(record, query) {
  if (!query || typeof query !== "object") return true;
  return Object.entries(query).every(([key, val]) => {
    if (key === "$or") return (val || []).some((q) => matches(record, q));
    if (key === "$and") return (val || []).every((q) => matches(record, q));
    if (key === "$nor") return !(val || []).some((q) => matches(record, q));
    const actual = getPath(record, key);
    if (!isOperatorObject(val)) return eqJs(actual, val);
    return Object.entries(val).every(([op, v]) => {
      switch (op) {
        case "$eq": return eqJs(actual, v);
        case "$ne": return !eqJs(actual, v);
        case "$in": return (v || []).some((x) => eqJs(actual, x));
        case "$nin": return !(v || []).some((x) => eqJs(actual, x));
        case "$exists": return v ? actual !== undefined && actual !== null : actual === undefined || actual === null;
        case "$gt": return actual != null && actual > norm(v);
        case "$gte": return actual != null && actual >= norm(v);
        case "$lt": return actual != null && actual < norm(v);
        case "$lte": return actual != null && actual <= norm(v);
        case "$regex": return typeof actual === "string" && new RegExp(v, val.$options || "").test(actual);
        case "$options": return true;
        default: return false;
      }
    });
  });
}
