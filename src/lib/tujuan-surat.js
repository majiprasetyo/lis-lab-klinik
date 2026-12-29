// Tujuan kunjungan "surat keterangan" di pendaftaran: pemohon datang untuk suratnya, jadi tidak
// ditanya surat pengantar/diagnosis (dicatat APS). Bila sekaligus cek lab (mis. MCU), jalur
// pengantar/konsultasi tetap dipakai dan tujuan_surat + keperluan_surat ikut tercatat.
import { PAKET_NAPZA } from "@/lib/katalog-napza";
import { PAKET_SKS } from "@/lib/katalog-sks";
import { itemDasarSurat } from "@/lib/surat";

export const TUJUAN_SURAT = {
  bebas_narkoba: {
    label: "Surat Bebas Narkoba",
    penuh: "Tes NAPZA urine, tanpa surat pengantar",
    paket: PAKET_NAPZA,
    syarat: "Surat Bebas Narkoba hanya terbit bila semua hasil tes NAPZA Negatif.",
  },
  sehat_jasmani: {
    label: "Surat Keterangan Sehat",
    penuh: "Pemeriksaan fisik oleh dokter, tanpa surat pengantar",
    paket: PAKET_SKS,
    syarat: "Isi Surat Keterangan Sehat ditentukan dokter sesuai hasil pemeriksaan.",
  },
};

export const JENIS_TUJUAN_SURAT = Object.keys(TUJUAN_SURAT);

export const labelTujuanSurat = (jenis) =>
  (jenis || [])
    .map((j) => TUJUAN_SURAT[j]?.label)
    .filter(Boolean)
    .join(" & ");

/** Keterangan klinis order permohonan surat (tampil di order, kasir, dan formulir permintaan). */
export const keteranganSurat = (jenis, keperluan) =>
  `Permohonan ${labelTujuanSurat(jenis)}: ${String(keperluan || "").trim()}`;

/** Surat bebas narkoba: obat tertentu dapat membuat skrining positif, jadi wajib ditanyakan. */
export const wajibTanyaObat = (jenis) => (jenis || []).includes("bebas_narkoba");

/** Pernyataan pemohon yang tercetak di formulir permintaan ("" bila tidak pernah dicatat). */
export function pernyataanPemohon(order) {
  if (!order?.aps_pernyataan) return "";
  if (!order.tujuan_surat?.length) {
    return "Saya meminta pemeriksaan ini atas kemauan sendiri tanpa permintaan dokter, dan memahami bahwa hasilnya perlu dikonsultasikan ke dokter.";
  }
  const syarat = order.tujuan_surat.map((j) => TUJUAN_SURAT[j]?.syarat).filter(Boolean);
  return [
    `Saya menyetujui pemeriksaan ini atas kemauan sendiri untuk pembuatan ${labelTujuanSurat(order.tujuan_surat)}, dan sudah dijelaskan bahwa:`,
    ...syarat,
  ].join(" ");
}

/** Paket untuk surat: kode bawaan, nama sama, atau paket yang seluruh isinya dasar surat itu. */
export function paketSurat(jenis, pakets, petaTest) {
  const { kode, nama } = TUJUAN_SURAT[jenis].paket;
  return (
    pakets.find((p) => String(p.kode || "").toUpperCase() === kode) ||
    pakets.find((p) => String(p.nama || "").toLowerCase() === nama.toLowerCase()) ||
    pakets.find(
      (p) =>
        p.test_kode?.length &&
        p.test_kode.every((k) => petaTest.has(k) && itemDasarSurat(petaTest.get(k), jenis))
    )
  );
}

/** Jenis surat yang belum punya pemeriksaan dasar di antara tes terpilih. */
export const suratTanpaTes = (jenis, tes) =>
  (jenis || []).filter((j) => !(tes || []).some((t) => itemDasarSurat(t, j)));
