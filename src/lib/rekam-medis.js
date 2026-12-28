// Menyatukan kunjungan LIS dan riwayat e-Labkesda untuk halaman Rekam Medis.
import { bagianLis, norm } from "@/lib/elabkesda-peta";

// Nama tes berbeda di kedua aplikasi yang boleh dibandingkan dalam satu baris: [bagian, kunci, label, pola].
const PADANAN = [
  ["Hematologi", "hb", "Hemoglobin", /^(hemoglobin|hb|hgb)( hb| hgb)?$/],
  ["Hematologi", "leukosit", "Leukosit", /^(jumlah |hitung )?(leukosit|lekosit|wbc)( wbc| hitung)?$/],
  ["Hematologi", "eritrosit", "Eritrosit", /^(jumlah |hitung )?(eritrosit|rbc)( rbc| hitung)?$/],
  ["Hematologi", "trombosit", "Trombosit", /^(jumlah |hitung )?(th?rombosit|plt)( plt| hitung)?$/],
  ["Hematologi", "hematokrit", "Hematokrit", /^(hematokrit|hct|ht)( hct| ht)?$/],
  ["Hematologi", "led", "Laju endap darah", /^(laju endap darah|led)( bse| led)?( 1 jam)?$/],
  ["Hematologi", "batang", "Neutrofil batang", /^(net?rofil|neutrofil) batang$/],
  ["Hematologi", "segmen", "Neutrofil segmen", /^neutrofil( segmen)?$/],
  ["Kimia Klinik", "gds", "Gula darah sewaktu", /^(gula darah|glukosa) sewaktu( gds)?( biotek)?$/],
  ["Kimia Klinik", "gdp", "Gula darah puasa", /^(gula darah|glukosa) puasa( gdp)?$/],
  ["Kimia Klinik", "g2pp", "Gula darah 2 jam PP", /^(gula darah|glukosa) 2 (jpp|jam pp|jam post ?prandial)$/],
  ["Kimia Klinik", "kreatinin", "Kreatinin", /^(creatinin|kreatinin)e?$/],
  ["Kimia Klinik", "kolesterol", "Kolesterol total", /^(cholesterol|kolesterol)( total)?$/],
  ["Kimia Klinik", "hdl", "HDL", /^(kolesterol |cholesterol )?hdl( kolesterol| cholesterol)?$/],
  ["Kimia Klinik", "ldl", "LDL", /^(kolesterol |cholesterol )?ldl( kolesterol| cholesterol)?( direk| direct)?$/],
  ["Kimia Klinik", "sgot", "SGOT/AST", /^(sgot|ast)( ast| sgot)?$/],
  ["Kimia Klinik", "sgpt", "SGPT/ALT", /^(sgpt|alt)( alt| sgpt)?$/],
];

// Di bagian ini nama yang sama muncul di beberapa kelompok (mis. Leukosit makroskopis & sedimen).
const PERLU_KELOMPOK = new Set(["Urinalisis", "Feses", "Mikrobiologi"]);
const HITUNG_SEL = new Set(["Hematologi|leukosit", "Hematologi|trombosit"]);

export function identitasTes(h) {
  const bagian = bagianLis(h.bagian) || h.bagian || "Lainnya";
  const n = norm(h.nama);
  const p = PADANAN.find(([b, , , pola]) => b === bagian && pola.test(n));
  if (p) return { kunci: `${bagian}|${p[1]}`, label: p[2], bagian };
  const kelompok = PERLU_KELOMPOK.has(bagian) ? h.kelompok || "" : "";
  return {
    kunci: `${bagian}|${norm(kelompok)}|${n}`,
    label: kelompok ? `${h.nama} (${kelompok.split(" › ").at(-1)})` : h.nama,
    bagian,
  };
}

/**
 * Angka untuk grafik, atau null bila tidak pasti. Hitung leukosit & trombosit disamakan ke sel/µL:
 * e-Labkesda menulis "6.800" (titik ribuan), LIS umumnya 6,8 ×10³/µL.
 */
export function angkaTren(h, kunci) {
  const sel = HITUNG_SEL.has(kunci);
  if (h.angka !== null && h.angka !== undefined) {
    if (!sel) return h.angka;
    const s = String(h.satuan || "").toLowerCase().replace(/\s/g, "");
    if (/10\^?\*?[3³]|10³|ribu|^k\//.test(s)) return h.angka * 1000;
    return /^(sel)?\/([uµμ]l|mm\^?[3³])$/.test(s) ? h.angka : null;
  }
  const t = String(h.nilai || "")
    .replace(/[*]/g, "")
    .replace(/\(.*\)\s*$/, "")
    .trim();
  if (sel) return /^\d{1,3}([.,]\d{3})+$|^\d{3,7}$/.test(t) ? Number(t.replace(/[.,]/g, "")) : null;
  if (!/^\d+([.,]\d+)?$/.test(t)) return null;
  // "1.616" bisa berarti ribuan; hanya berat jenis urine yang pasti desimal.
  if (/^\d{1,3}[.,]\d{3}$/.test(t) && !/^(bj|berat jenis)/i.test(h.nama)) return null;
  return Number(t.replace(",", "."));
}

/** Baris per tes yang pernah diperiksa minimal 2 kali, kolom per kunjungan (terbaru dulu). */
export function susunTren(kunjungan) {
  const peta = new Map();
  kunjungan.forEach((k) => {
    k.hasil.forEach((h) => {
      const id = identitasTes(h);
      if (!peta.has(id.kunci)) peta.set(id.kunci, { ...id, isi: {}, rujukan: "" });
      const baris = peta.get(id.kunci);
      if (!baris.rujukan && h.rujukan) {
        // Satuan rujukan ditulis agar tidak tertukar dengan satuan sumbu grafik.
        const lengkap = !h.satuan || h.rujukan.includes(h.satuan);
        baris.rujukan = lengkap ? h.rujukan : `${h.rujukan} ${h.satuan}`;
      }
      if (!baris.isi[k.id]) baris.isi[k.id] = { ...h, angkaTren: angkaTren(h, id.kunci) };
    });
  });
  const baris = [...peta.values()].filter((b) => Object.keys(b.isi).length > 1);
  const urutanBagian = [...new Set(baris.map((b) => b.bagian))];
  baris.sort((a, b) => urutanBagian.indexOf(a.bagian) - urutanBagian.indexOf(b.bagian));
  const kolom = kunjungan.filter((k) => baris.some((b) => b.isi[k.id]));
  return { baris, kolom };
}

/** Titik grafik satu tes, urut dari yang terlama. */
export function titikTren(baris, kolom) {
  return kolom
    .filter((k) => baris.isi[k.id] && baris.isi[k.id].angkaTren !== null)
    .map((k) => ({
      waktu: Date.parse(k.waktu),
      nilai: baris.isi[k.id].angkaTren,
      teks: [baris.isi[k.id].nilai, baris.isi[k.id].satuan].filter(Boolean).join(" "),
      sumber: k.sumber,
    }))
    .sort((a, b) => a.waktu - b.waktu);
}

export function satuanTren(baris) {
  if (HITUNG_SEL.has(baris.kunci)) return "sel/µL";
  return Object.values(baris.isi).find((h) => h.satuan)?.satuan || "";
}

/** Hasil dikelompokkan per bagian/kelompok dengan urutan asli. */
export function perKelompok(hasil = []) {
  const grup = [];
  for (const h of hasil) {
    const judul = [h.bagian, h.kelompok].filter(Boolean).join(" › ");
    if (grup.at(-1)?.judul !== judul) grup.push({ judul, isi: [] });
    grup.at(-1).isi.push(h);
  }
  return grup;
}
