export const TZ = "Asia/Jakarta";

function partsOf(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (!d || Number.isNaN(d.getTime())) return null;
  const fmt = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: TZ,
  });
  return Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
}

export function formatTanggal(value) {
  const p = partsOf(value);
  return p ? `${p.day}/${p.month}/${p.year}` : "—";
}

export function formatTanggalWaktu(value) {
  const p = partsOf(value);
  return p ? `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}` : "—";
}

export function formatJam(value) {
  const p = partsOf(value);
  return p ? `${p.hour}:${p.minute}:${p.second}` : "";
}

export function hariIniJakarta() {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: TZ,
  }).format(new Date());
}

/** Sisa hari menuju tanggal (YYYY-MM-DD), dihitung dari hari ini di Asia/Jakarta. */
export function sisaHari(dateStr) {
  if (!dateStr) return null;
  const target = new Date(`${String(dateStr).slice(0, 10)}T00:00:00+07:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date(`${hariIniJakarta()}T00:00:00+07:00`);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function statusMasaBerlaku(dateStr) {
  const sisa = sisaHari(dateStr);
  if (sisa === null) return { level: "kosong", sisa: null, label: "Belum diisi" };
  if (sisa < 0) return { level: "kedaluwarsa", sisa, label: `Kedaluwarsa ${Math.abs(sisa)} hari` };
  if (sisa <= 60) return { level: "segera", sisa, label: `${sisa} hari lagi` };
  return { level: "aman", sisa, label: "Berlaku" };
}

export function inisial(nama) {
  if (!nama) return "—";
  return nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

export function rupiah(n) {
  if (n === null || n === undefined || n === "") return "—";
  return new Intl.NumberFormat("id-ID").format(Number(n));
}

/** Rapikan nomor HP ke format internasional tanpa tanda: 0812… / 812… → 62812… */
export function nomorWa(nomor) {
  let digit = String(nomor || "").replace(/\D/g, "");
  if (!digit) return "";
  if (digit.startsWith("0")) digit = `62${digit.slice(1)}`;
  else if (digit.startsWith("8")) digit = `62${digit}`;
  return digit;
}

/** Tautan cek WhatsApp; kosong bila nomor belum diisi. */
export function tautanWa(nomor) {
  const digit = nomorWa(nomor);
  return digit ? `https://wa.me/${digit}` : "";
}

export function angka(n, desimal = 0) {
  if (n === null || n === undefined || n === "") return "—";
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: desimal,
    maximumFractionDigits: desimal,
  }).format(Number(n));
}