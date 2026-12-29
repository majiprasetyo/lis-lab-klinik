// Pengelompokan paket pemeriksaan untuk pemilih cepat di pendaftaran.
// Grup & nama dasar bisa di-override dari master paket (grup_paket, nama_dasar_paket).

export const GRUP_PAKET = [
  "Hematologi",
  "Kimia Klinik",
  "Imunoserologi",
  "Urinalisis",
  "Mikrobiologi / Parasitologi",
  "Feses",
  "Toksikologi / NAPZA",
  "Lainnya",
];

/** Bagian pemeriksaan (Test.bagian) → grup chip paket. */
const PETA_BAGIAN = {
  Hematologi: "Hematologi",
  "Kimia Klinik": "Kimia Klinik",
  Imunoserologi: "Imunoserologi",
  Urinalisis: "Urinalisis",
  Mikrobiologi: "Mikrobiologi / Parasitologi",
  Feses: "Feses",
  Toksikologi: "Toksikologi / NAPZA",
};

/** Nama dasar paket: override master, atau teks sebelum tanda kurung pertama. */
export function namaDasarPaket(p) {
  const override = String(p?.nama_dasar_paket || "").trim();
  if (override) return override;
  const nama = String(p?.nama || "").trim();
  const i = nama.indexOf("(");
  return (i > 0 ? nama.slice(0, i) : nama).trim() || nama;
}

/** Keterangan varian, mis. "3 Slide" dari "Morbus Hansen (3 Slide)". */
export function labelVarian(p) {
  const dasar = namaDasarPaket(p);
  const sisa = String(p?.nama || "").trim().slice(dasar.length);
  return sisa.replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
}

/** Singkatan isi paket, mis. "COC · AMP · MET", bila semua tes punya singkatan di akhir namanya. */
export function singkatanIsiPaket(p, petaTes) {
  const kode = Array.isArray(p?.test_kode) ? p.test_kode : [];
  const singkat = kode.map((k) => /\(([A-Z0-9]{2,5})\)\s*$/.exec(petaTes?.get?.(k)?.nama || "")?.[1]);
  return singkat.length > 1 && singkat.length <= 8 && singkat.every(Boolean)
    ? singkat.join(" · ")
    : "";
}

/** Grup paket: override master, atau kategori mayoritas isi paket (>50%), selain itu Lainnya. */
export function grupPaket(p, petaBagian) {
  const override = String(p?.grup_paket || "").trim();
  if (override) return override;

  const hitung = new Map();
  let total = 0;
  (Array.isArray(p?.test_kode) ? p.test_kode : []).forEach((kode) => {
    const grup = PETA_BAGIAN[petaBagian?.get?.(kode)];
    if (!grup) return;
    hitung.set(grup, (hitung.get(grup) || 0) + 1);
    total += 1;
  });
  if (!total) return "Lainnya";

  const [teratas, jumlah] = [...hitung.entries()].sort((a, b) => b[1] - a[1])[0];
  return jumlah > total / 2 ? teratas : "Lainnya";
}

/** Susun paket per grup → nama dasar → daftar varian (urutan grup tetap). */
export function kelompokkanPaket(paket = [], petaBagian) {
  const grup = new Map();
  paket.forEach((p) => {
    if (!p) return;
    const g = grupPaket(p, petaBagian);
    const dasar = namaDasarPaket(p);
    if (!grup.has(g)) grup.set(g, new Map());
    const isi = grup.get(g);
    if (!isi.has(dasar)) isi.set(dasar, []);
    isi.get(dasar).push(p);
  });

  return GRUP_PAKET.filter((g) => grup.has(g)).map((g) => ({
    grup: g,
    dasar: [...grup.get(g).entries()].map(([nama, varian]) => ({ nama, varian })),
  }));
}