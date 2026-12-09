// Surat Keterangan Bebas Narkoba (SKBN): aturan kelayakan yang dipakai bersama
// oleh server (penerbitan) dan browser (status tombol, pratinjau).
//
// Pemeriksaan termasuk panel narkoba bila master Test.tes_narkoba = true.
// Surat hanya boleh terbit bila:
//   1. order sudah selesai (semua hasil divalidasi),
//   2. order memuat minimal satu parameter narkoba,
//   3. setiap parameter narkoba sudah divalidasi dan hasilnya NEGATIF.

export const FORMAT_NOMOR_SKBN_BAWAAN = "{urut}/SKBN/LAB/{bulan_romawi}/{tahun}";

export const KEPERLUAN_SKBN = [
  "Melamar pekerjaan",
  "Persyaratan CPNS / PPPK",
  "Pendaftaran sekolah / perguruan tinggi",
  "Persyaratan TNI / POLRI",
  "Pengurusan SIM / izin",
  "Persyaratan pernikahan",
  "Persyaratan pencalonan / jabatan",
];

const POLA_NEGATIF = /^(negatif|negative|neg|non[\s-]?reaktif|tidak\s+terdeteksi|not\s+detected)\b/i;
const POLA_POSITIF = /\b(positif|positive)\b/i;

/**
 * Hasil kualitatif dianggap negatif hanya bila teksnya diawali "Negatif" (atau padanannya)
 * dan tidak memuat kata "positif". Hasil angka atau teks lain TIDAK dianggap negatif —
 * dokumen ini berdampak hukum, jadi lebih aman menolak daripada salah menerbitkan.
 */
export function hasilNegatif(nilai) {
  const t = String(nilai ?? "").trim();
  return !!t && POLA_NEGATIF.test(t) && !POLA_POSITIF.test(t);
}

/**
 * Evaluasi kelayakan SKBN dari item lembar hasil (bentuk data `muatCetak`):
 * item = { test_nama, tes_narkoba, hasil: { nilai, status } | null }.
 */
export function evaluasiSkbn({ order, items }) {
  const panel = (items || []).filter((it) => it.tes_narkoba);
  const alasan = [];

  if (!panel.length) {
    return {
      adaPanel: false,
      layak: false,
      panel,
      alasan: ["Order tidak memuat pemeriksaan narkoba (tandai di Master Pemeriksaan)."],
    };
  }

  if (!["selesai", "diserahkan"].includes(order?.status)) {
    alasan.push("Order belum selesai — semua hasil harus divalidasi terlebih dahulu.");
  }

  panel.forEach((it) => {
    const h = it.hasil;
    if (!h) alasan.push(`${it.test_nama}: hasil belum diisi.`);
    else if (h.status && h.status !== "divalidasi") {
      alasan.push(`${it.test_nama}: hasil belum divalidasi.`);
    } else if (!hasilNegatif(h.nilai)) {
      alasan.push(`${it.test_nama}: hasil "${h.nilai}" — bukan Negatif.`);
    }
  });

  return { adaPanel: true, layak: alasan.length === 0, panel, alasan };
}

/** Ada parameter yang hasilnya bukan negatif (positif) — beda dengan "belum lengkap". */
export function adaHasilPositif(panel) {
  return (panel || []).some(
    (it) => it.hasil && (!it.hasil.status || it.hasil.status === "divalidasi") && !hasilNegatif(it.hasil.nilai)
  );
}
