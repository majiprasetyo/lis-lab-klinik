// Utilitas tanggal & usia yang dipakai di server maupun klien.
export const TZ = "Asia/Jakarta";

function bagianTanggal(v) {
  if (typeof v === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (m) return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  }
  const d = v instanceof Date ? v : new Date(v);
  if (!d || Number.isNaN(d.getTime())) return null;
  const f = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: TZ,
  });
  const [y, m, dd] = f.format(d).split("-").map(Number);
  return { y, m, d: dd };
}

/** Tanggal kalender Asia/Jakarta dalam format YYYY-MM-DD. */
export function tanggalJakarta(d = new Date()) {
  const p = bagianTanggal(d);
  if (!p) return "";
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** Usia dalam teks, contoh "35 th 2 bl" / "8 bl" / "12 hr". */
export function usiaTeks(tglLahir, ref = new Date()) {
  if (!tglLahir) return "";
  const l = bagianTanggal(tglLahir);
  const r = bagianTanggal(ref);
  if (!l || !r) return "";
  let bulan = (r.y - l.y) * 12 + (r.m - l.m);
  if (r.d < l.d) bulan -= 1;
  if (bulan < 0) return "";
  const th = Math.floor(bulan / 12);
  const bl = bulan % 12;
  if (th > 0) return `${th} th ${bl} bl`;
  if (bl > 0) return `${bl} bl`;
  const hari = Math.max(
    0,
    Math.round((Date.UTC(r.y, r.m - 1, r.d) - Date.UTC(l.y, l.m - 1, l.d)) / 86400000)
  );
  return `${hari} hr`;
}

/** Tanggal lahir + usia, untuk tampilan label/ringkasan. */
export function tanggalLahirUsia(tglLahir) {
  if (!tglLahir) return "—";
  const [y, m, d] = String(tglLahir).slice(0, 10).split("-");
  return `${d}/${m}/${y} · ${usiaTeks(tglLahir)}`;
}