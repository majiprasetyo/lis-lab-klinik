// Modul Mutu & Keselamatan: indikator mutu, dasbor, ringkasan periode,
// dan rekap bukti akreditasi. Semua penulisan lewat helper audit.
import { auditedWrite } from "@/lib/lab.server";
import { laporanTat } from "@/lib/tat.server";
import { formatTanggal, formatTanggalWaktu } from "@/lib/format";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function teks(v) {
  return String(v ?? "").trim();
}

function bulat(n, d = 2) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return null;
  const p = 10 ** d;
  return Math.round(Number(n) * p) / p;
}

export function rentangPeriode(periode) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(periode || ""));
  if (!m) throw new Error("Periode harus berformat YYYY-MM");
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) throw new Error("Periode tidak valid");
  const akhir = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const from = `${periode}-01`;
  const to = `${periode}-${String(akhir).padStart(2, "0")}`;
  return {
    from,
    to,
    mulai: new Date(`${from}T00:00:00+07:00`).toISOString(),
    selesai: new Date(`${to}T23:59:59.999+07:00`).toISOString(),
  };
}

function periodeSebelumnya(periode) {
  const [y, m] = String(periode).split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function nilaiSebelumnya(svc, indicator_id, periode) {
  const rows = daftar(
    await svc.entities.IndicatorValue.filter(
      { indicator_id, periode: periodeSebelumnya(periode), is_deleted: { $ne: true } },
      { limit: 1 }
    )
  );
  return rows[0]?.nilai ?? null;
}

function perluAnalisis(nilai, sebelum) {
  if (nilai === null || nilai === undefined || nilai === "") return false;
  if (sebelum === null || sebelum === undefined) return false;
  const n = Number(nilai);
  const s = Number(sebelum);
  if (!Number.isFinite(n) || !Number.isFinite(s)) return false;
  if (s === 0) return n !== 0;
  return (Math.abs(n - s) / Math.abs(s)) * 100 > 20;
}

/** Hitung numerator/denominator indikator otomatis dari data aplikasi. */
export async function hitungOtomatis(base44, indikator, periode) {
  const svc = base44.asServiceRole;
  const { from, to, mulai, selesai } = rentangPeriode(periode);
  const aktif = { is_deleted: { $ne: true } };

  switch (indikator.sumber_otomatis) {
    case "tat": {
      const { rows } = await laporanTat(base44, { from, to });
      const dinilai = rows.filter((r) => r.memenuhi !== null && r.memenuhi !== undefined);
      return { numerator: dinilai.filter((r) => r.memenuhi).length, denominator: dinilai.length };
    }
    case "penolakan_spesimen": {
      const rows = daftar(
        await svc.entities.Specimen.filter(
          { ...aktif, created_date: { $gte: mulai, $lte: selesai } },
          { limit: 3000 }
        )
      );
      return {
        numerator: rows.filter((r) => r.status === "ditolak").length,
        denominator: rows.length,
      };
    }
    case "lapor_kritis": {
      const laporan = daftar(
        await svc.entities.CriticalReport.filter(
          { ...aktif, waktu_lapor: { $gte: mulai, $lte: selesai } },
          { limit: 2000 }
        )
      );
      if (!laporan.length) return { numerator: 0, denominator: 0 };
      const ids = [...new Set(laporan.map((l) => l.result_id).filter(Boolean))];
      const hasil = ids.length
        ? daftar(
            await svc.entities.Result.filter({ id: { $in: ids }, ...aktif }, { limit: 2000 })
          )
        : [];
      const peta = new Map(hasil.map((h) => [h.id, h]));
      let numerator = 0;
      let denominator = 0;
      laporan.forEach((l) => {
        const h = peta.get(l.result_id);
        if (!h?.waktu_hasil || !l.waktu_lapor) return;
        const menit = (new Date(l.waktu_lapor) - new Date(h.waktu_hasil)) / 60000;
        denominator += 1;
        if (menit <= 30) numerator += 1;
      });
      return { numerator, denominator };
    }
    case "identifikasi": {
      const rows = daftar(
        await svc.entities.Specimen.filter(
          { ...aktif, waktu_ambil: { $gte: mulai, $lte: selesai } },
          { limit: 3000 }
        )
      );
      return {
        numerator: rows.filter((r) => Array.isArray(r.identitas_dicek) && r.identitas_dicek.length >= 2)
          .length,
        denominator: rows.length,
      };
    }
    case "qc_diterima": {
      const rows = daftar(
        await svc.entities.QcRun.filter(
          { ...aktif, waktu: { $gte: mulai, $lte: selesai } },
          { limit: 3000 }
        )
      );
      return {
        numerator: rows.filter((r) => r.status === "diterima").length,
        denominator: rows.length,
      };
    }
    case "pme": {
      const rows = daftar(
        await svc.entities.EqaCycle.filter(
          { ...aktif, tanggal_kirim: { $gte: from, $lte: to } },
          { limit: 1000 }
        )
      );
      return {
        numerator: rows.filter((r) => r.kategori === "memuaskan").length,
        denominator: rows.length,
      };
    }
    case "skm": {
      const rows = daftar(
        await svc.entities.SkmResponse.filter(
          { ...aktif, tanggal: { $gte: from, $lte: to } },
          { limit: 2000 }
        )
      );
      // IKM Permenpan RB 14/2017 = (Σ skor U1..U9 / (9 × n)) × 25 = (Σ skor / (36 × n)) × 100.
      let totalSkor = 0;
      let totalUnsur = 0;
      for (const r of rows) {
        for (const k of ["u1", "u2", "u3", "u4", "u5", "u6", "u7", "u8", "u9"]) {
          const v = Number(r?.[k]);
          if (v >= 1 && v <= 4) {
            totalSkor += v;
            totalUnsur += 1;
          }
        }
      }
      return {
        numerator: totalSkor,
        denominator: totalUnsur * 4,
      };
    }
    default:
      return null;
  }
}

/** Pratinjau nilai indikator untuk satu periode (belum disimpan). */
export async function hitungIndikator(base44, { indicator_id, periode }) {
  const svc = base44.asServiceRole;
  const ind = await svc.entities.QualityIndicator.get(indicator_id);
  const sebelum = await nilaiSebelumnya(svc, ind.id, periode);
  const hasil = await hitungOtomatis(base44, ind, periode);
  if (!hasil) {
    return {
      manual: true,
      numerator: null,
      denominator: null,
      nilai: null,
      sebelumnya: sebelum,
      perlu_analisis: false,
    };
  }
  const nilai = hasil.denominator
    ? bulat((hasil.numerator / hasil.denominator) * 100, 2)
    : null;
  return {
    manual: false,
    numerator: hasil.numerator,
    denominator: hasil.denominator,
    nilai,
    sebelumnya: sebelum,
    perlu_analisis: perluAnalisis(nilai, sebelum),
  };
}

export async function simpanIndikator(base44, data) {
  const me = await base44.auth.me();
  const payload = {
    kode: teks(data.kode).toUpperCase(),
    nama: teks(data.nama),
    jenis: data.jenis,
    definisi: teks(data.definisi),
    numerator: teks(data.numerator),
    denominator: teks(data.denominator),
    target: Number(data.target),
    arah: data.arah,
    sumber_otomatis: data.sumber_otomatis,
    frekuensi: data.frekuensi,
    aktif: data.aktif !== false,
  };
  if (!payload.kode || !payload.nama) throw new Error("Kode dan nama indikator wajib diisi");
  if (data.id) {
    return auditedWrite(base44, {
      tabel: "QualityIndicator",
      aksi: "update",
      id: data.id,
      data: payload,
      me,
    });
  }
  return auditedWrite(base44, { tabel: "QualityIndicator", aksi: "create", data: payload, me });
}

export async function simpanNilaiIndikator(base44, data) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const ind = await svc.entities.QualityIndicator.get(data.indicator_id);
  const periode = String(data.periode || "");
  rentangPeriode(periode);

  const nilai = data.nilai === null || data.nilai === "" ? null : Number(data.nilai);
  if (nilai === null || Number.isNaN(nilai)) throw new Error("Nilai capaian wajib diisi");

  const sebelum = await nilaiSebelumnya(svc, ind.id, periode);
  const analisis = teks(data.analisis);
  if (perluAnalisis(nilai, sebelum) && !analisis) {
    throw new Error(
      `Nilai berubah lebih dari 20% dari periode sebelumnya (${sebelum}% → ${nilai}%). Analisis wajib diisi.`
    );
  }

  const payload = {
    indicator_id: ind.id,
    kode: ind.kode,
    periode,
    numerator: data.numerator === null || data.numerator === "" ? null : Number(data.numerator),
    denominator:
      data.denominator === null || data.denominator === "" ? null : Number(data.denominator),
    nilai,
    sumber: data.sumber === "otomatis" ? "otomatis" : "manual",
    analisis,
    rencana_tindak_lanjut: teks(data.rencana_tindak_lanjut),
    diisi_oleh_email: me.email,
    waktu_isi: new Date().toISOString(),
  };

  const ada =
    daftar(
      await svc.entities.IndicatorValue.filter(
        { indicator_id: ind.id, periode, is_deleted: { $ne: true } },
        { limit: 1 }
      )
    )[0] || null;

  if (ada) {
    return auditedWrite(base44, {
      tabel: "IndicatorValue",
      aksi: "update",
      id: ada.id,
      data: payload,
      me,
    });
  }
  return auditedWrite(base44, { tabel: "IndicatorValue", aksi: "create", data: payload, me });
}

/** Indikator aktif + seluruh nilai pada satu tahun (untuk dasbor & grafik tren). */
export async function dasborMutu(base44, { tahun }) {
  const svc = base44.asServiceRole;
  const th = String(tahun || "").slice(0, 4);
  const periode = Array.from({ length: 12 }, (_, i) => `${th}-${String(i + 1).padStart(2, "0")}`);

  const [indikator, nilai] = await Promise.all([
    svc.entities.QualityIndicator.filter(
      { is_deleted: { $ne: true }, aktif: { $ne: false } },
      { sort: "kode", limit: 200 }
    ),
    svc.entities.IndicatorValue.filter(
      { periode: { $in: periode }, is_deleted: { $ne: true } },
      { limit: 2000 }
    ),
  ]);

  const daftarIndikator = daftar(indikator);
  const daftarNilai = daftar(nilai);

  return {
    tahun: th,
    periode,
    indikator: daftarIndikator.map((ind) => {
      const milik = daftarNilai
        .filter((v) => v.indicator_id === ind.id)
        .sort((a, b) => String(a.periode).localeCompare(String(b.periode)));
      return { ...ind, nilai: milik };
    }),
  };
}

/** Ringkasan data satu periode sebagai bahan rapat tinjauan manajemen. */
export async function ringkasanPeriode(base44, { periode }) {
  const svc = base44.asServiceRole;
  const { from, to, mulai, selesai } = rentangPeriode(periode);
  const aktif = { is_deleted: { $ne: true } };

  const [indikator, nilai, qc, pme, insiden, keluhan, tindakan] = await Promise.all([
    svc.entities.QualityIndicator.filter({ ...aktif }, { sort: "kode", limit: 200 }),
    svc.entities.IndicatorValue.filter({ ...aktif, periode }, { limit: 500 }),
    svc.entities.QcRun.filter({ ...aktif, waktu: { $gte: mulai, $lte: selesai } }, { limit: 3000 }),
    svc.entities.EqaCycle.filter({ ...aktif, tanggal_kirim: { $gte: from, $lte: to } }, { limit: 500 }),
    svc.entities.Incident.filter({ ...aktif, tanggal_kejadian: { $gte: from, $lte: to } }, { limit: 500 }),
    svc.entities.Complaint.filter({ ...aktif, tanggal: { $gte: from, $lte: to } }, { limit: 500 }),
    svc.entities.CorrectiveAction.filter({ ...aktif, status: "terbuka" }, { limit: 500 }),
  ]);

  const daftarIndikator = daftar(indikator);
  const petaNilai = new Map(daftar(nilai).map((v) => [v.indicator_id, v]));
  const qcRows = daftar(qc);
  const pmeRows = daftar(pme);
  const insidenRows = daftar(insiden);
  const keluhanRows = daftar(keluhan);

  return {
    periode,
    indikator: daftarIndikator.map((ind) => {
      const v = petaNilai.get(ind.id) || null;
      return {
        kode: ind.kode,
        nama: ind.nama,
        target: ind.target,
        arah: ind.arah,
        nilai: v?.nilai ?? null,
        capai:
          v?.nilai === null || v?.nilai === undefined
            ? null
            : ind.arah === "rendah_baik"
              ? Number(v.nilai) <= Number(ind.target)
              : Number(v.nilai) >= Number(ind.target),
      };
    }),
    qc: {
      total: qcRows.length,
      diterima: qcRows.filter((r) => r.status === "diterima").length,
      peringatan: qcRows.filter((r) => r.status === "peringatan").length,
      ditolak: qcRows.filter((r) => r.status === "ditolak").length,
    },
    pme: {
      total: pmeRows.length,
      memuaskan: pmeRows.filter((r) => r.kategori === "memuaskan").length,
    },
    insiden: {
      total: insidenRows.length,
      dilaporkan: insidenRows.filter((r) => r.status === "dilaporkan").length,
      investigasi: insidenRows.filter((r) => r.status === "investigasi").length,
      selesai: insidenRows.filter((r) => r.status === "selesai").length,
      merah: insidenRows.filter((r) => r.grading_risiko === "merah").length,
    },
    keluhan: {
      total: keluhanRows.length,
      baru: keluhanRows.filter((r) => r.status === "baru").length,
      diproses: keluhanRows.filter((r) => r.status === "diproses").length,
      selesai: keluhanRows.filter((r) => r.status === "selesai").length,
    },
    tindakan: {
      terbuka: daftar(tindakan).length,
      daftar: daftar(tindakan).map((t) => ({
        tanggal: formatTanggal(t.tanggal),
        masalah: t.masalah,
        petugas: t.petugas_email || "—",
      })),
    },
  };
}

/** Rekap data pendukung bukti akreditasi untuk satu standar. */
export async function rekapAkreditasi(base44, { modul, from, to }) {
  const svc = base44.asServiceRole;
  const mulai = new Date(`${from}T00:00:00+07:00`).toISOString();
  const selesai = new Date(`${to}T23:59:59.999+07:00`).toISOString();
  const aktif = { is_deleted: { $ne: true } };
  const bagian = [];
  const tambah = (judul, kolom, baris, lebar) => bagian.push({ judul, kolom, baris, lebar });
  const ambil = async (tabel, query, opsi = { limit: 1000 }) =>
    daftar(await svc.entities[tabel].filter(query, opsi));

  switch (modul) {
    case "identitas": {
      const sp = await ambil(
        "Specimen",
        { ...aktif, waktu_ambil: { $gte: mulai, $lte: selesai } },
        { sort: "waktu_ambil", limit: 800 }
      );
      tambah(
        "Pencocokan identitas saat sampling",
        [
          { key: "no_lab", label: "No. lab" },
          { key: "jenis", label: "Spesimen" },
          { key: "waktu", label: "Waktu ambil" },
          { key: "identitas", label: "Identitas dicocokkan" },
          { key: "jumlah", label: "Jml" },
        ],
        sp.map((s) => ({
          no_lab: s.no_lab,
          jenis: s.jenis_spesimen || "—",
          waktu: formatTanggalWaktu(s.waktu_ambil),
          identitas: (s.identitas_dicek || []).join(", ") || "—",
          jumlah: (s.identitas_dicek || []).length,
        })),
        [30, 32, 32, 78, 12]
      );
      const ho = await ambil(
        "Handover",
        { ...aktif, waktu_serah: { $gte: mulai, $lte: selesai } },
        { sort: "-waktu_serah", limit: 800 }
      );
      tambah(
        "Verifikasi identitas saat serah hasil",
        [
          { key: "no_lab", label: "No. lab" },
          { key: "penerima", label: "Diserahkan ke" },
          { key: "hubungan", label: "Hubungan" },
          { key: "identitas", label: "Identitas dicek" },
          { key: "media", label: "Media" },
          { key: "waktu", label: "Waktu" },
        ],
        ho.map((h) => ({
          no_lab: h.no_lab,
          penerima: h.diserahkan_ke || "—",
          hubungan: h.hubungan || "—",
          identitas: (h.identitas_dicek || []).join(", ") || "—",
          media: h.media || "—",
          waktu: formatTanggalWaktu(h.waktu_serah),
        })),
        [26, 34, 24, 44, 22, 32]
      );
      break;
    }
    case "nilai_kritis": {
      const nilai = await ambil("CriticalValue", { ...aktif }, { limit: 500 });
      tambah(
        "Master nilai kritis",
        [
          { key: "test", label: "Pemeriksaan" },
          { key: "bawah", label: "Batas bawah" },
          { key: "atas", label: "Batas atas" },
          { key: "kualitatif", label: "Nilai kualitatif" },
          { key: "dasar", label: "Dasar (SK)" },
        ],
        nilai.map((n) => ({
          test: n.test_nama || n.test_kode,
          bawah: n.kritis_bawah ?? "—",
          atas: n.kritis_atas ?? "—",
          kualitatif: n.nilai_kualitatif || "—",
          dasar: n.dasar_perubahan || "—",
        })),
        [46, 26, 26, 40, 44]
      );
      const lapor = await ambil(
        "CriticalReport",
        { ...aktif, waktu_lapor: { $gte: mulai, $lte: selesai } },
        { sort: "-waktu_lapor", limit: 800 }
      );
      tambah(
        "Pelaporan nilai kritis",
        [
          { key: "waktu", label: "Waktu lapor" },
          { key: "no_lab", label: "No. lab" },
          { key: "test", label: "Pemeriksaan" },
          { key: "nilai", label: "Nilai" },
          { key: "penerima", label: "Penerima" },
          { key: "media", label: "Media" },
          { key: "readback", label: "Read back" },
        ],
        lapor.map((l) => ({
          waktu: formatTanggalWaktu(l.waktu_lapor),
          no_lab: l.no_lab,
          test: l.test_nama,
          nilai: l.nilai,
          penerima: `${l.penerima_nama || "—"}${l.penerima_jabatan ? ` (${l.penerima_jabatan})` : ""}`,
          media: l.media || "—",
          readback: l.read_back_ok ? "Ya" : "Tidak",
        })),
        [30, 26, 34, 22, 38, 18, 14]
      );
      break;
    }
    case "keluhan": {
      const rows = await ambil(
        "Complaint",
        { ...aktif, tanggal: { $gte: from, $lte: to } },
        { sort: "-tanggal", limit: 800 }
      );
      tambah(
        "Keluhan dan tindak lanjut",
        [
          { key: "tanggal", label: "Tanggal" },
          { key: "sumber", label: "Sumber" },
          { key: "saluran", label: "Saluran" },
          { key: "isi", label: "Isi keluhan" },
          { key: "tindak", label: "Tindak lanjut" },
          { key: "status", label: "Status" },
        ],
        rows.map((r) => ({
          tanggal: formatTanggal(r.tanggal),
          sumber: r.sumber || "—",
          saluran: r.saluran || "—",
          isi: r.isi_keluhan || "—",
          tindak: r.tindak_lanjut || "—",
          status: r.status || "—",
        })),
        [22, 22, 22, 60, 44, 20]
      );
      const semuaIndikator = await ambil("QualityIndicator", { ...aktif }, { limit: 200 });
      const kepuasan = semuaIndikator.filter((k) =>
        String(k.nama || "").toLowerCase().includes("kepuasan")
      );
      if (kepuasan.length) {
        const nilai = await ambil(
          "IndicatorValue",
          { ...aktif, indicator_id: { $in: kepuasan.map((k) => k.id) }, periode: { $gte: `${from.slice(0, 4)}-01`, $lte: `${from.slice(0, 4)}-12` } },
          { limit: 100 }
        );
        tambah(
          "Indikator kepuasan pelanggan",
          [
            { key: "periode", label: "Periode" },
            { key: "nama", label: "Indikator" },
            { key: "target", label: "Target" },
            { key: "nilai", label: "Nilai" },
            { key: "analisis", label: "Analisis" },
          ],
          nilai.map((v) => ({
            periode: v.periode,
            nama: kepuasan.find((k) => k.id === v.indicator_id)?.nama || v.kode,
            target: kepuasan.find((k) => k.id === v.indicator_id)?.target ?? "—",
            nilai: v.nilai,
            analisis: v.analisis || "—",
          })),
          [24, 58, 20, 20, 60]
        );
      }
      break;
    }
    case "indikator": {
      const [indikator, nilai] = await Promise.all([
        ambil("QualityIndicator", { ...aktif }, { sort: "kode", limit: 200 }),
        ambil("IndicatorValue", { ...aktif, periode: { $gte: from.slice(0, 7), $lte: to.slice(0, 7) } }, { limit: 500 }),
      ]);
      tambah(
        "Capaian indikator mutu",
        [
          { key: "kode", label: "Kode" },
          { key: "nama", label: "Indikator" },
          { key: "periode", label: "Periode" },
          { key: "target", label: "Target" },
          { key: "nilai", label: "Nilai" },
          { key: "capai", label: "Capai" },
          { key: "analisis", label: "Analisis" },
        ],
        nilai.map((v) => {
          const ind = indikator.find((i) => i.id === v.indicator_id);
          const capai =
            !ind || v.nilai === null
              ? null
              : ind.arah === "rendah_baik"
                ? Number(v.nilai) <= Number(ind.target)
                : Number(v.nilai) >= Number(ind.target);
          return {
            kode: v.kode,
            nama: ind?.nama || v.kode,
            periode: v.periode,
            target: ind?.target ?? "—",
            nilai: v.nilai,
            capai: capai === null ? "—" : capai ? "Ya" : "Tidak",
            analisis: v.analisis || "—",
          };
        }),
        [18, 56, 20, 18, 18, 16, 46]
      );
      break;
    }
    case "risiko": {
      const rows = await ambil("Risk", { ...aktif }, { sort: "-skor", limit: 500 });
      tambah(
        "Register risiko",
        [
          { key: "proses", label: "Proses" },
          { key: "risiko", label: "Risiko" },
          { key: "skor", label: "Skor" },
          { key: "tingkat", label: "Tingkat" },
          { key: "pengendalian", label: "Pengendalian" },
          { key: "pemilik", label: "Pemilik" },
          { key: "status", label: "Status" },
        ],
        rows.map((r) => ({
          proses: r.proses,
          risiko: r.risiko,
          skor: r.skor,
          tingkat: r.tingkat,
          pengendalian: r.rencana_pengendalian || r.pengendalian_saat_ini || "—",
          pemilik: r.pemilik_risiko || "—",
          status: r.status,
        })),
        [22, 54, 14, 20, 44, 26, 22]
      );
      break;
    }
    case "insiden": {
      const rows = await ambil(
        "Incident",
        { ...aktif, tanggal_kejadian: { $gte: from, $lte: to } },
        { sort: "-tanggal_kejadian", limit: 800 }
      );
      tambah(
        "Laporan insiden",
        [
          { key: "tanggal", label: "Tanggal" },
          { key: "jenis", label: "Jenis" },
          { key: "lokasi", label: "Lokasi" },
          { key: "grading", label: "Grading" },
          { key: "status", label: "Status" },
          { key: "investigasi", label: "Hasil investigasi" },
        ],
        rows.map((r) => ({
          tanggal: formatTanggal(r.tanggal_kejadian),
          jenis: r.jenis,
          lokasi: r.lokasi || "—",
          grading: r.grading_risiko || "—",
          status: r.status,
          investigasi: r.hasil_investigasi || "—",
        })),
        [22, 18, 30, 20, 22, 70]
      );
      break;
    }
    case "dokumen": {
      const rows = await ambil("ControlledDocument", { ...aktif }, { sort: "nomor_dokumen", limit: 500 });
      tambah(
        "Daftar dokumen terkendali",
        [
          { key: "nomor", label: "Nomor" },
          { key: "judul", label: "Judul" },
          { key: "jenis", label: "Jenis" },
          { key: "revisi", label: "Revisi" },
          { key: "berlaku", label: "Berlaku" },
          { key: "review", label: "Review berikut" },
          { key: "status", label: "Status" },
        ],
        rows.map((r) => ({
          nomor: r.nomor_dokumen,
          judul: r.judul,
          jenis: r.jenis,
          revisi: r.revisi_ke || "—",
          berlaku: formatTanggal(r.tanggal_berlaku),
          review: formatTanggal(r.tanggal_review_berikut),
          status: r.status,
        })),
        [34, 54, 22, 14, 22, 24, 22]
      );
      const ack = await ambil("DocumentAcknowledgement", { ...aktif }, { limit: 1000 });
      const perDokumen = {};
      ack.forEach((a) => {
        perDokumen[a.document_id] = (perDokumen[a.document_id] || 0) + 1;
      });
      tambah(
        "Sosialisasi dokumen (bukti baca)",
        [
          { key: "nomor", label: "Nomor" },
          { key: "judul", label: "Judul" },
          { key: "jumlah", label: "Jumlah pembaca" },
        ],
        rows.map((r) => ({
          nomor: r.nomor_dokumen,
          judul: r.judul,
          jumlah: perDokumen[r.id] || 0,
        })),
        [40, 110, 32]
      );
      break;
    }
    case "penolakan": {
      const rows = await ambil(
        "Specimen",
        { ...aktif, status: "ditolak", waktu_tolak: { $gte: mulai, $lte: selesai } },
        { sort: "-waktu_tolak", limit: 800 }
      );
      tambah(
        "Spesimen ditolak",
        [
          { key: "waktu", label: "Waktu" },
          { key: "no_lab", label: "No. lab" },
          { key: "jenis", label: "Spesimen" },
          { key: "alasan", label: "Alasan" },
          { key: "catatan", label: "Catatan" },
        ],
        rows.map((r) => ({
          waktu: formatTanggalWaktu(r.waktu_tolak),
          no_lab: r.no_lab,
          jenis: r.jenis_spesimen || "—",
          alasan: r.alasan_tolak || "—",
          catatan: r.catatan_tolak || "—",
        })),
        [30, 28, 34, 40, 50]
      );
      break;
    }
    case "rujukan": {
      const rows = await ambil("ReferenceRange", { ...aktif }, { sort: "test_kode", limit: 800 });
      tambah(
        "Nilai rujukan",
        [
          { key: "test", label: "Pemeriksaan" },
          { key: "jk", label: "JK" },
          { key: "rentang", label: "Rentang" },
          { key: "satuan", label: "Satuan" },
          { key: "sumber", label: "Sumber (SK)" },
        ],
        rows.map((r) => ({
          test: r.test_nama || r.test_kode,
          jk: r.jenis_kelamin || "Semua",
          rentang:
            r.teks_rujukan ||
            [r.nilai_bawah, r.nilai_atas].filter((v) => v !== null && v !== undefined).join(" – ") ||
            "—",
          satuan: r.satuan || "—",
          sumber: r.sumber || r.dasar_perubahan || "—",
        })),
        [46, 16, 44, 24, 52]
      );
      break;
    }
    case "tat": {
      const { rows } = await laporanTat(base44, { from, to });
      const perBagian = {};
      rows.forEach((r) => {
        if (r.memenuhi === null || r.memenuhi === undefined) return;
        const b = perBagian[r.bagian] || { total: 0, memenuhi: 0 };
        b.total += 1;
        if (r.memenuhi) b.memenuhi += 1;
        perBagian[r.bagian] = b;
      });
      tambah(
        "Kepatuhan waktu tunggu per bagian",
        [
          { key: "bagian", label: "Bagian" },
          { key: "total", label: "Jumlah hasil" },
          { key: "memenuhi", label: "Memenuhi target" },
          { key: "persen", label: "%" },
        ],
        Object.entries(perBagian).map(([bagian, v]) => ({
          bagian,
          total: v.total,
          memenuhi: v.memenuhi,
          persen: v.total ? Math.round((v.memenuhi / v.total) * 1000) / 10 : 0,
        })),
        [60, 40, 40, 42]
      );
      tambah(
        "Rincian waktu tunggu hasil",
        [
          { key: "no_lab", label: "No. lab" },
          { key: "test", label: "Pemeriksaan" },
          { key: "menit", label: "Menit" },
          { key: "target", label: "Target" },
          { key: "memenuhi", label: "Memenuhi" },
        ],
        rows.slice(0, 400).map((r) => ({
          no_lab: r.no_lab,
          test: r.test_nama,
          menit: r.menit ?? "—",
          target: r.target ?? "—",
          memenuhi: r.memenuhi === null ? "—" : r.memenuhi ? "Ya" : "Tidak",
        })),
        [34, 76, 24, 24, 24]
      );
      break;
    }
    case "suhu": {
      const rows = await ambil(
        "TemperatureLog",
        { ...aktif, tanggal: { $gte: from, $lte: to } },
        { sort: "-waktu", limit: 800 }
      );
      tambah(
        "Pemantauan suhu dan kelembaban",
        [
          { key: "waktu", label: "Waktu" },
          { key: "lokasi", label: "Lokasi" },
          { key: "suhu", label: "Suhu (°C)" },
          { key: "kelembaban", label: "Kelembaban (%)" },
          { key: "batas", label: "Batas" },
          { key: "status", label: "Status" },
          { key: "tindakan", label: "Tindakan" },
        ],
        rows.map((r) => ({
          waktu: formatTanggalWaktu(r.waktu),
          lokasi: r.lokasi,
          suhu: r.suhu,
          kelembaban: r.kelembaban ?? "—",
          batas: `${r.batas_suhu_min ?? "—"} – ${r.batas_suhu_max ?? "—"}`,
          status: r.di_luar_batas ? "Di luar batas" : "Sesuai",
          tindakan: r.tindakan || "—",
        })),
        [30, 34, 18, 24, 22, 26, 28]
      );
      break;
    }
    case "alat": {
      const alat = await ambil("Instrument", { ...aktif }, { sort: "nama_alat", limit: 300 });
      tambah(
        "Inventaris alat",
        [
          { key: "nama", label: "Alat" },
          { key: "merek", label: "Merek/tipe" },
          { key: "seri", label: "No. seri" },
          { key: "lokasi", label: "Lokasi" },
          { key: "status", label: "Status" },
        ],
        alat.map((r) => ({
          nama: r.nama_alat,
          merek: [r.merek, r.tipe].filter(Boolean).join(" ") || "—",
          seri: r.no_seri || "—",
          lokasi: r.lokasi || "—",
          status: r.status,
        })),
        [50, 44, 30, 34, 24]
      );
      const log = await ambil(
        "InstrumentLog",
        { ...aktif, tanggal: { $gte: from, $lte: to } },
        { sort: "-tanggal", limit: 800 }
      );
      tambah(
        "Pemeliharaan dan kalibrasi",
        [
          { key: "tanggal", label: "Tanggal" },
          { key: "alat", label: "Alat" },
          { key: "jenis", label: "Kegiatan" },
          { key: "hasil", label: "Hasil" },
          { key: "petugas", label: "Petugas" },
          { key: "jadwal", label: "Jadwal berikut" },
        ],
        log.map((r) => ({
          tanggal: formatTanggal(r.tanggal),
          alat: r.nama_alat || "—",
          jenis: r.jenis,
          hasil: r.hasil || "—",
          petugas: r.pihak_luar || r.petugas_email || "—",
          jadwal: formatTanggal(r.jadwal_berikutnya),
        })),
        [24, 44, 32, 20, 38, 24]
      );
      break;
    }
    case "reagen": {
      const rows = await ambil("Reagent", { ...aktif }, { sort: "nama", limit: 500 });
      tambah(
        "Reagen dan bahan",
        [
          { key: "nama", label: "Nama" },
          { key: "jenis", label: "Jenis" },
          { key: "lot", label: "Lot" },
          { key: "kedaluwarsa", label: "Kedaluwarsa" },
          { key: "stok", label: "Stok" },
          { key: "verifikasi", label: "Verifikasi" },
          { key: "status", label: "Status" },
        ],
        rows.map((r) => ({
          nama: r.nama,
          jenis: r.jenis,
          lot: r.no_lot,
          kedaluwarsa: formatTanggal(r.tgl_kedaluwarsa),
          stok: `${r.stok ?? "—"} ${r.satuan_stok || ""}`.trim(),
          verifikasi: r.verifikasi_lot || "—",
          status: r.status || "—",
        })),
        [46, 22, 24, 24, 22, 24, 20]
      );
      break;
    }
    case "sdm": {
      const staf = await ambil("Staff", { ...aktif }, { sort: "nama", limit: 300 });
      tambah(
        "Data staf",
        [
          { key: "nama", label: "Nama" },
          { key: "profesi", label: "Profesi" },
          { key: "jabatan", label: "Jabatan" },
          { key: "str", label: "STR berlaku" },
          { key: "sip", label: "SIP berlaku" },
        ],
        staf.map((r) => ({
          nama: r.nama,
          profesi: r.profesi || "—",
          jabatan: r.jabatan || "—",
          str: formatTanggal(r.str_berlaku),
          sip: formatTanggal(r.sip_berlaku),
        })),
        [50, 44, 36, 26, 26]
      );
      const latih = await ambil(
        "Training",
        { ...aktif, tanggal_mulai: { $gte: from, $lte: to } },
        { sort: "-tanggal_mulai", limit: 500 }
      );
      tambah(
        "Pelatihan dan pengembangan kompetensi",
        [
          { key: "tanggal", label: "Tanggal" },
          { key: "staf", label: "Staf" },
          { key: "jenis", label: "Jenis" },
          { key: "judul", label: "Kegiatan" },
          { key: "jam", label: "Jam" },
        ],
        latih.map((r) => ({
          tanggal: formatTanggal(r.tanggal_mulai),
          staf: r.nama_staf || "—",
          jenis: r.jenis,
          judul: r.judul,
          jam: r.jumlah_jam ?? "—",
        })),
        [24, 40, 28, 68, 22]
      );
      break;
    }
    case "pme": {
      const rows = await ambil(
        "EqaCycle",
        { ...aktif, tanggal_kirim: { $gte: from, $lte: to } },
        { sort: "-tanggal_kirim", limit: 500 }
      );
      tambah(
        "Hasil pemantapan mutu eksternal",
        [
          { key: "penyelenggara", label: "Penyelenggara" },
          { key: "siklus", label: "Siklus" },
          { key: "test", label: "Pemeriksaan" },
          { key: "nilai", label: "Nilai lab" },
          { key: "target", label: "Target" },
          { key: "skor", label: "Skor" },
          { key: "kategori", label: "Kategori" },
        ],
        rows.map((r) => ({
          penyelenggara: r.penyelenggara,
          siklus: `${r.siklus} ${r.tahun}`,
          test: r.test_kode,
          nilai: r.nilai_lab ?? "—",
          target: r.nilai_target ?? "—",
          skor: r.skor ?? "—",
          kategori: r.kategori,
        })),
        [42, 30, 26, 24, 22, 18, 20]
      );
      break;
    }
    case "banding": {
      const rows = await ambil(
        "ComparisonStudy",
        { ...aktif, tanggal: { $gte: from, $lte: to } },
        { sort: "-tanggal", limit: 300 }
      );
      tambah(
        "Uji banding antar alat/metode",
        [
          { key: "tanggal", label: "Tanggal" },
          { key: "test", label: "Pemeriksaan" },
          { key: "a", label: "Alat A" },
          { key: "b", label: "Alat B" },
          { key: "n", label: "n" },
          { key: "bias", label: "Bias %" },
          { key: "r", label: "r" },
          { key: "kesimpulan", label: "Kesimpulan" },
        ],
        rows.map((r) => ({
          tanggal: formatTanggal(r.tanggal),
          test: r.test_kode,
          a: r.alat_a,
          b: r.alat_b,
          n: r.jumlah_sampel ?? "—",
          bias: r.bias_persen ?? "—",
          r: r.koefisien_korelasi_r ?? "—",
          kesimpulan: r.kesimpulan || "—",
        })),
        [24, 24, 30, 30, 12, 20, 14, 28]
      );
      break;
    }
    case "qc": {
      const rows = await ambil(
        "QcRun",
        { ...aktif, waktu: { $gte: mulai, $lte: selesai } },
        { sort: "-waktu", limit: 800 }
      );
      tambah(
        "Pemantapan mutu internal",
        [
          { key: "tanggal", label: "Tanggal" },
          { key: "test", label: "Pemeriksaan" },
          { key: "level", label: "Level" },
          { key: "nilai", label: "Nilai" },
          { key: "z", label: "Z-score" },
          { key: "status", label: "Status" },
          { key: "aturan", label: "Aturan dilanggar" },
        ],
        rows.map((r) => ({
          tanggal: formatTanggal(r.tanggal),
          test: r.test_kode,
          level: r.level || "—",
          nilai: r.nilai,
          z: r.zscore ?? "—",
          status: r.status,
          aturan: (r.aturan_dilanggar || []).join(", ") || "—",
        })),
        [24, 30, 16, 22, 20, 24, 46]
      );
      const tindakan = await ambil("CorrectiveAction", { ...aktif }, { sort: "-tanggal", limit: 500 });
      tambah(
        "Tindakan perbaikan",
        [
          { key: "tanggal", label: "Tanggal" },
          { key: "sumber", label: "Sumber" },
          { key: "masalah", label: "Masalah" },
          { key: "tindakan", label: "Tindakan" },
          { key: "status", label: "Status" },
        ],
        tindakan.map((r) => ({
          tanggal: formatTanggal(r.tanggal),
          sumber: r.sumber,
          masalah: r.masalah,
          tindakan: r.tindakan || "—",
          status: r.status,
        })),
        [24, 22, 60, 54, 22]
      );
      break;
    }
    case "review": {
      const rows = await ambil(
        "ManagementReview",
        { ...aktif, tanggal: { $gte: from, $lte: to } },
        { sort: "-tanggal", limit: 200 }
      );
      tambah(
        "Tinjauan manajemen",
        [
          { key: "tanggal", label: "Tanggal" },
          { key: "periode", label: "Periode data" },
          { key: "peserta", label: "Peserta" },
          { key: "keputusan", label: "Keputusan" },
          { key: "tindak", label: "Rencana tindak lanjut" },
        ],
        rows.map((r) => ({
          tanggal: formatTanggal(r.tanggal),
          periode: r.periode,
          peserta: r.peserta || "—",
          keputusan: r.keputusan || "—",
          tindak: r.rencana_tindak_lanjut || "—",
        })),
        [24, 24, 40, 46, 48]
      );
      break;
    }
    default:
      throw new Error("Modul bukti akreditasi tidak dikenal");
  }

  return { bagian };
}