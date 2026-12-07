// Aturan frekuensi klaim non-kapitasi BPJS (kerja sama langsung BPJS KC Karawang).
// Hanya peringatan — petugas tetap boleh melanjutkan order.
import { tanggalJakarta } from "@/lib/waktu";

export const LABEL_PENJAMIN = { umum: "Umum", bpjs: "BPJS" };

export const LABEL_LAYANAN_BPJS = {
  prolanis_prb: "Prolanis / PRB",
  skrining: "Skrining",
};

export const ATURAN_PROLAMIS = [
  ["per_bulan_1x", "1x per bulan"],
  ["per_tahun_2x", "2x per tahun"],
  ["jarak_min_hari", "Jarak minimal (hari)"],
  ["sesuai_indikasi", "Sesuai indikasi"],
];

export const ATURAN_SKRINING = [
  ["per_tahun_1x", "1x per tahun"],
  ["seumur_hidup_1x", "1x seumur hidup"],
];

const NAMA_BULAN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

/** "2026-11-12" → "12 Nov 2026". */
export function tanggalRingkas(nilai) {
  const [y, m, d] = String(nilai || "").slice(0, 10).split("-");
  if (!y || !m || !d) return "—";
  return `${Number(d)} ${NAMA_BULAN[Number(m) - 1] || m} ${y}`;
}

function bulanDari(tgl) {
  return String(tgl || "").slice(0, 7);
}

function tahunDari(tgl) {
  return String(tgl || "").slice(0, 4);
}

function selisihHari(dari, sampai) {
  const a = new Date(`${String(dari).slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${String(sampai).slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}

/**
 * Peringatan frekuensi per tes terpilih pada order BPJS.
 * riwayat: [{ test_kode, grup, tanggal }] dari order BPJS pasien yang tidak batal.
 */
export function periksaFrekuensiBpjs({
  tes = [],
  jenis_layanan,
  riwayat = [],
  hariIni = tanggalJakarta(),
}) {
  const peringatan = [];
  if (!jenis_layanan) return peringatan;

  tes.forEach((t) => {
    if (!t?.kode) return;

    if (!t.dijamin_bpjs) {
      peringatan.push({
        kode: t.kode,
        nama: t.nama,
        jenis: "tidak_dijamin",
        pesan: `${t.nama} tidak dijamin BPJS non kapitasi — periksa kesesuaian dengan BPJS KC Karawang`,
      });
      return;
    }

    const aturan =
      jenis_layanan === "prolanis_prb" ? t.frekuensi_prolanis : t.frekuensi_skrining;
    if (!aturan || aturan === "sesuai_indikasi") return;

    const relevan = riwayat
      .filter((r) =>
        t.grup_frekuensi_bpjs ? r.grup === t.grup_frekuensi_bpjs : r.test_kode === t.kode
      )
      .map((r) => r.tanggal)
      .filter(Boolean)
      .sort();

    if (!relevan.length) return;
    const terakhir = relevan[relevan.length - 1];
    let pesan = "";

    if (aturan === "per_bulan_1x") {
      const samaBulan = relevan.filter((d) => bulanDari(d) === bulanDari(hariIni));
      if (samaBulan.length) {
        pesan = `${t.nama} sudah diperiksa bulan ini (${tanggalRingkas(samaBulan[samaBulan.length - 1])})`;
      }
    } else if (aturan === "per_tahun_2x") {
      const samaTahun = relevan.filter((d) => tahunDari(d) === tahunDari(hariIni));
      if (samaTahun.length >= 2) {
        pesan = `${t.nama} sudah ${samaTahun.length}x tahun ini (terakhir ${tanggalRingkas(samaTahun[samaTahun.length - 1])}), batas 2x/tahun`;
      }
    } else if (aturan === "per_tahun_1x") {
      const samaTahun = relevan.filter((d) => tahunDari(d) === tahunDari(hariIni));
      if (samaTahun.length) {
        pesan = `${t.nama} sudah diperiksa tahun ini (${tanggalRingkas(samaTahun[samaTahun.length - 1])})`;
      }
    } else if (aturan === "seumur_hidup_1x") {
      pesan = `${t.nama} sudah pernah diperiksa (${tanggalRingkas(terakhir)}) — klaim hanya 1x seumur hidup`;
    } else if (aturan === "jarak_min_hari") {
      const minimal = Number(t.jarak_min_hari) || 0;
      const selisih = selisihHari(terakhir, hariIni);
      if (minimal > 0 && selisih !== null && selisih < minimal) {
        pesan = `${t.nama} baru ${selisih} hari lalu (${tanggalRingkas(terakhir)}), minimal ${minimal} hari`;
      }
    }

    if (pesan) peringatan.push({ kode: t.kode, nama: t.nama, jenis: "frekuensi", pesan });
  });

  return peringatan;
}