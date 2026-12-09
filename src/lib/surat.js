// Surat keterangan yang diterbitkan dari order laboratorium. Konfigurasi dan aturan
// kelayakan dipakai bersama oleh server (penerbitan) dan browser (tombol, pratinjau).
//
// Item order menjadi dasar surat bila master Test menandainya:
//   - bebas_narkoba : Test.tes_narkoba = true          (semua harus NEGATIF)
//   - sehat_jasmani : Test.dasar_surat memuat "sehat_jasmani" (mis. TB, BB, tensi, fisik umum)
//   - buta_warna    : Test.dasar_surat memuat "buta_warna"    (mis. tes Ishihara)
import { evaluasiSkbn, KEPERLUAN_SKBN } from "@/lib/surat-narkoba";

export const KEPERLUAN_UMUM = KEPERLUAN_SKBN;

export const JENIS_SURAT = {
  bebas_narkoba: {
    judul: "SURAT KETERANGAN BEBAS NARKOBA",
    label: "Surat bebas narkoba",
    singkat: "SKBN",
    kunciFormat: "format_nomor_skbn",
    formatBawaan: "{urut}/SKBN/LAB/{bulan_romawi}/{tahun}",
    hanyaDokter: false,
  },
  sehat_jasmani: {
    judul: "SURAT KETERANGAN SEHAT",
    label: "Surat sehat jasmani",
    singkat: "SKS",
    kunciFormat: "format_nomor_sks",
    formatBawaan: "{urut}/SKS/LAB/{bulan_romawi}/{tahun}",
    // Menyatakan sehat adalah keputusan medis: penerbit & penandatangan harus dokter.
    hanyaDokter: true,
  },
  buta_warna: {
    judul: "SURAT KETERANGAN PEMERIKSAAN BUTA WARNA",
    label: "Surat buta warna",
    singkat: "SKBW",
    kunciFormat: "format_nomor_skbw",
    formatBawaan: "{urut}/SKBW/LAB/{bulan_romawi}/{tahun}",
    hanyaDokter: false,
  },
};

export const DAFTAR_JENIS_SURAT = Object.keys(JENIS_SURAT);

/** Pilihan untuk Test.dasar_surat di master pemeriksaan (narkoba punya tanda sendiri). */
export const OPSI_DASAR_SURAT = [
  ["sehat_jasmani", "Surat keterangan sehat jasmani"],
  ["buta_warna", "Surat keterangan buta warna"],
];

export const KESIMPULAN_SEHAT = [
  ["sehat", "Sehat jasmani"],
  ["sehat_catatan", "Sehat jasmani dengan catatan"],
];

/** Apakah item (bentuk data muatCetak) termasuk dasar surat jenis ini. */
export function itemDasarSurat(it, jenis) {
  if (jenis === "bebas_narkoba") return !!it.tes_narkoba;
  return Array.isArray(it.dasar_surat) && it.dasar_surat.includes(jenis);
}

/** Jenis surat yang tersedia untuk sekumpulan kode tes (dipakai tombol di detail order). */
export function jenisSuratTersedia(items, petaTest) {
  return DAFTAR_JENIS_SURAT.filter((jenis) =>
    (items || []).some((it) => {
      const t = petaTest.get(it.test_kode);
      return t && itemDasarSurat({ tes_narkoba: t.tes_narkoba, dasar_surat: t.dasar_surat }, jenis);
    })
  );
}

/** Hasil buta warna dianggap normal bila teksnya diawali "Normal" atau "Tidak buta warna". */
export function hasilWarnaNormal(nilai) {
  return /^(normal|tidak\s+buta\s+warna)\b/i.test(String(nilai ?? "").trim());
}

/** Kalimat kesimpulan surat buta warna dari hasil-hasil tervalidasi. */
export function kesimpulanButaWarna(panel) {
  const nilai = (panel || []).map((it) => it.hasil?.nilai || it.nilai).filter(Boolean);
  if (nilai.length && nilai.every(hasilWarnaNormal)) return "TIDAK BUTA WARNA (NORMAL)";
  const tidakNormal = nilai.filter((n) => !hasilWarnaNormal(n));
  return tidakNormal.length ? tidakNormal.join(", ").toUpperCase() : "—";
}

/**
 * Kelayakan surat untuk satu order.
 * Hasil: { adaPanel, layak, panel, alasan[] }.
 */
export function evaluasiSurat(data, jenis) {
  if (jenis === "bebas_narkoba") return evaluasiSkbn(data);

  const { order, items } = data;
  const panel = (items || []).filter((it) => itemDasarSurat(it, jenis));
  if (!panel.length) {
    return {
      adaPanel: false,
      layak: false,
      panel,
      alasan: ["Order tidak memuat pemeriksaan dasar surat ini (tandai di Master Pemeriksaan)."],
    };
  }

  const alasan = [];
  if (!["selesai", "diserahkan"].includes(order?.status)) {
    alasan.push("Order belum selesai — semua hasil harus divalidasi terlebih dahulu.");
  }
  panel.forEach((it) => {
    const h = it.hasil;
    if (!h) alasan.push(`${it.test_nama}: hasil belum diisi.`);
    else if (h.status && h.status !== "divalidasi") alasan.push(`${it.test_nama}: hasil belum divalidasi.`);
  });
  return { adaPanel: true, layak: alasan.length === 0, panel, alasan };
}
