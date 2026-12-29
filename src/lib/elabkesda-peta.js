import { PAKET_NAPZA } from "@/lib/katalog-napza";

// Pemetaan pemeriksaan e-Labkesda → master LIS (Paket / Test) untuk impor order otomatis.
// e-Labkesda tidak menampilkan kode pemeriksaan di halaman detail, jadi pencocokan memakai nama:
//   baris induk "BAGIAN / NAMA" (mis. "HEMATOLOGI / DARAH LENGKAP") dengan sub-parameter "↳ ...".
// Bila ada nama yang tidak cocok, tambahkan di ALIAS di bawah: kunci = nama pemeriksaan e-Labkesda
// (huruf kecil, tanpa bagian), nilai = { paket: "KODE-PAKET" } atau { tes: ["KODE", ...] }.
// Nama yang sudah sama dengan master LIS tidak perlu ditulis di sini.

export const ALIAS = {
  creatinin: { tes: ["KREA"] },
  "gula darah puasa": { tes: ["GDP"] },
  "gula darah 2 jpp": { tes: ["G2PP"] },
  "gula darah sewaktu": { tes: ["GDS"] },
  "cholesterol total": { tes: ["CHOL"] },
  // "NAPZA / (TES NAPZA)" — panel 6 parameter (lihat katalog-napza.js).
  "(tes napza)": { paket: PAKET_NAPZA.kode },
  "feses rutin": { tes: ["F-WARNA", "F-KONS", "F-DRL", "F-ERI", "F-LEU", "F-TELUR", "F-AMUBA"] },
};

// Baris e-Labkesda yang bukan pemeriksaan laboratorium: dilewati tanpa peringatan.
const ABAIKAN = new Set(["pemeriksaan fisik dokter"]);

// Bagian e-Labkesda → bagian LIS.
const BAGIAN = {
  hematologi: "Hematologi",
  "kimia klinik": "Kimia Klinik",
  urinalisa: "Urinalisis",
  urinalisis: "Urinalisis",
  feses: "Feses",
  "mikrobiologi klinik": "Mikrobiologi",
  mikrobiologi: "Mikrobiologi",
  imunoserologi: "Imunoserologi",
  napza: "Toksikologi",
  toksikologi: "Toksikologi",
  molekuler: "Molekuler",
};

export const norm = (v) =>
  String(v || "")
    .toLowerCase()
    .replace(/^[a-z]\.\s+/, "") // "B. Pagi" → "pagi"
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function bagianLis(bagianElabkesda) {
  return BAGIAN[String(bagianElabkesda || "").toLowerCase().trim()] || "";
}

/**
 * @param {{tests: object[], pakets: object[]}} master  Test & Paket aktif dari LIS
 * @param {{bagian: string, nama: string, sub?: string[]}} item  satu baris induk e-Labkesda
 * @returns {{paket?: object, tests: object[], tak_cocok: string[]}}
 */
export function petakanItem({ tests, pakets }, item) {
  const kunci = `${String(item.bagian || "").toLowerCase().trim()} / ${String(item.nama || "").toLowerCase().trim()}`;
  const n = norm(item.nama);
  const bag = bagianLis(item.bagian);
  const byKode = (k) => tests.find((t) => t.kode === k);
  const isiPaket = (p) => (p.test_kode || []).map(byKode).filter(Boolean);

  if (ABAIKAN.has(n)) return { tests: [], tak_cocok: [], abaikan: true };

  // "MORBUS HANSEN (LEPRAE) 4 SLIDE" → paket Morbus Hansen (4 Slide).
  const mh = /morbus hansen.*?(\d)\s*slide/i.exec(item.nama || "");
  const alias =
    ALIAS[kunci] || ALIAS[String(item.nama || "").toLowerCase().trim()] || (mh ? { paket: `PK-MH${mh[1]}` } : null);
  if (alias?.paket) {
    const p = pakets.find((x) => x.kode === alias.paket);
    if (p) return { paket: p, tests: isiPaket(p), tak_cocok: [] };
  }
  if (alias?.tes) {
    const ts = alias.tes.map(byKode).filter(Boolean);
    if (ts.length) return { tests: ts, tak_cocok: [] };
  }

  // 1) Nama paket sama persis.
  const paket = pakets.find((p) => norm(p.nama) === n);
  if (paket) return { paket, tests: isiPaket(paket), tak_cocok: [] };

  // 2) Nama tes sama persis (bagian sama didahulukan); "SGOT/AST" cocok dengan "SGOT" atau "AST".
  const namaTes = (t) => [norm(t.nama), ...String(t.nama || "").split("/").map(norm)];
  const tes =
    tests.find((t) => namaTes(t).includes(n) && (!bag || t.bagian === bag)) ||
    tests.find((t) => namaTes(t).includes(n));
  if (tes) return { tests: [tes], tak_cocok: [] };

  // 3) Sub-parameter dicocokkan satu per satu ke Test di bagian yang sama.
  const sub = (item.sub || []).map((s) => ({ asli: s, n: norm(s) })).filter((s) => s.n);
  if (sub.length) {
    const calon = bag ? tests.filter((t) => t.bagian === bag) : tests;
    const hasil = [];
    const tak = [];
    for (const s of sub) {
      const sama = calon.filter((t) => norm(t.nama) === s.n);
      const akhir = calon.filter((t) => norm(t.nama).endsWith(` ${s.n}`));
      const t = sama.length === 1 ? sama[0] : !sama.length && akhir.length === 1 ? akhir[0] : null;
      if (t) {
        if (!hasil.includes(t)) hasil.push(t);
      } else tak.push(s.asli);
    }
    // Paket yang isinya sama persis dengan sub yang cocok → pakai paketnya.
    const kodeSet = new Set(hasil.map((t) => t.kode));
    const paketSama = !tak.length
      ? pakets.find(
          (p) => (p.test_kode || []).length === kodeSet.size && (p.test_kode || []).every((k) => kodeSet.has(k))
        )
      : null;
    if (paketSama) return { paket: paketSama, tests: isiPaket(paketSama), tak_cocok: [] };
    if (hasil.length) return { tests: hasil, tak_cocok: tak.length ? [`${item.nama}: ${tak.join(", ")}`] : [] };
  }

  // 4) Awalan nama paket yang unik, mis. "Darah Lengkap" → satu-satunya paket berawalan itu.
  const awal = pakets.filter((p) => norm(p.nama).startsWith(`${n} `));
  if (awal.length === 1) return { paket: awal[0], tests: isiPaket(awal[0]), tak_cocok: [] };

  return { tests: [], tak_cocok: [[item.bagian, item.nama].filter(Boolean).join(" / ")] };
}
