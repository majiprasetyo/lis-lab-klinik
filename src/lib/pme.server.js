// PME (uji profisiensi), uji banding alat, dan verifikasi metode — PM 1.2, 1.3.
// Perhitungan skor, bias, korelasi, CV dilakukan di server sebelum disimpan.
import { auditedWrite } from "@/lib/lab.server";
import { hariIniJakarta } from "@/lib/format";
import { bulat, hitungBanding, hitungVerifikasi } from "@/lib/qc";

const IZIN = ["admin", "analis", "mutu"];

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function pastikanTulis(me) {
  if (!(me?.role === "admin" || IZIN.includes(me?.lab_role))) {
    throw Object.assign(new Error("Anda tidak berwenang mengelola data pemantapan mutu"), {
      status: 403,
    });
  }
}

async function pastikanTest(svc, kode) {
  const test = daftar(
    await svc.entities.Test.filter({ kode, is_deleted: { $ne: true } }, { limit: 1 })
  )[0];
  if (!test) throw new Error("Kode pemeriksaan tidak ditemukan.");
  return test;
}

function teks(v, maks = 300) {
  return String(v || "").trim().slice(0, maks);
}

/** PME: skor z (atau persen) dan kategori dihitung dari nilai lab vs target. */
export async function simpanEqa(base44, data) {
  const me = await base44.auth.me();
  pastikanTulis(me);
  const svc = base44.asServiceRole;
  await pastikanTest(svc, data.test_kode);

  const tahun = Number(data.tahun);
  if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) {
    throw new Error("Tahun PME tidak valid.");
  }
  if (!teks(data.penyelenggara)) throw new Error("Penyelenggara wajib diisi.");
  if (!teks(data.siklus)) throw new Error("Siklus wajib diisi.");

  const kosong = (v) => v === null || v === undefined || v === "";
  const lab = kosong(data.nilai_lab) ? null : Number(data.nilai_lab);
  const target = kosong(data.nilai_target) ? null : Number(data.nilai_target);
  const sd = kosong(data.sd_atau_batas) ? null : Number(data.sd_atau_batas);
  let skor = null;
  let kategori = "memuaskan";

  if (Number.isFinite(lab) && Number.isFinite(target) && Number.isFinite(sd) && sd > 0) {
    const z = (lab - target) / sd;
    skor = bulat(z, 2);
    const abs = Math.abs(z);
    kategori = abs <= 2 ? "memuaskan" : abs <= 3 ? "peringatan" : "tidak_memuaskan";
  } else if (Number.isFinite(lab) && Number.isFinite(target) && target !== 0) {
    const persen = (lab / target) * 100;
    skor = bulat(persen, 1);
    kategori = persen >= 80 ? "memuaskan" : "tidak_memuaskan";
  }

  if (data.manual && ["memuaskan", "peringatan", "tidak_memuaskan"].includes(data.kategori)) {
    kategori = data.kategori;
  }

  const { id } = await auditedWrite(base44, {
    tabel: "EqaCycle",
    aksi: data.id ? "update" : "create",
    id: data.id,
    me,
    data: {
      penyelenggara: teks(data.penyelenggara, 160),
      tahun,
      siklus: teks(data.siklus, 80),
      test_kode: data.test_kode,
      nilai_lab: Number.isFinite(lab) ? lab : null,
      nilai_target: Number.isFinite(target) ? target : null,
      sd_atau_batas: Number.isFinite(sd) ? sd : null,
      skor,
      kategori,
      tanggal_kirim: data.tanggal_kirim || null,
      batas_kirim: data.batas_kirim || null,
      tindak_lanjut: teks(data.tindak_lanjut, 600),
      berkas_laporan: data.berkas_laporan || "",
      berkas_nama: teks(data.berkas_nama, 160),
      petugas_email: me.email,
    },
  });
  return { id, skor, kategori };
}

/** Uji banding dua alat/metode: rata-rata selisih, bias %, korelasi r. */
export async function simpanBanding(base44, data) {
  const me = await base44.auth.me();
  pastikanTulis(me);
  const svc = base44.asServiceRole;
  await pastikanTest(svc, data.test_kode);

  const pasangan = (data.pasangan_data || [])
    .filter((p) => Number.isFinite(Number(p?.a)) && Number.isFinite(Number(p?.b)))
    .map((p) => ({ a: Number(p.a), b: Number(p.b) }));
  if (pasangan.length < 2) throw new Error("Minimal dua pasangan data A dan B.");
  if (!teks(data.alat_a, 120) || !teks(data.alat_b, 120)) {
    throw new Error("Alat/metode A dan B wajib diisi.");
  }

  const h = hitungBanding(pasangan);
  const batas = Number(data.batas_terima) > 0 ? Number(data.batas_terima) : 10;
  const lulus =
    h.bias_persen !== null &&
    Math.abs(h.bias_persen) <= batas &&
    (h.r === null || h.r >= 0.975);

  const { id } = await auditedWrite(base44, {
    tabel: "ComparisonStudy",
    aksi: data.id ? "update" : "create",
    id: data.id,
    me,
    data: {
      test_kode: data.test_kode,
      alat_a: teks(data.alat_a, 120),
      alat_b: teks(data.alat_b, 120),
      tanggal: data.tanggal || hariIniJakarta(),
      pasangan_data: pasangan,
      jumlah_sampel: h.n,
      rata_selisih: bulat(h.rata_selisih, 4),
      bias_persen: bulat(h.bias_persen, 2),
      koefisien_korelasi_r: bulat(h.r, 4),
      batas_terima: batas,
      kesimpulan: lulus ? "lulus" : "tidak_lulus",
      catatan: teks(data.catatan, 600),
      petugas_email: me.email,
    },
  });
  return { id, ...h, kesimpulan: lulus ? "lulus" : "tidak_lulus" };
}

/** Verifikasi metode: CV% presisi dan bias% akurasi terhadap target. */
export async function simpanVerifikasiMetode(base44, data) {
  const me = await base44.auth.me();
  pastikanTulis(me);
  const svc = base44.asServiceRole;
  await pastikanTest(svc, data.test_kode);

  const presisi = (data.data_presisi || [])
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v));
  const akurasi = (data.data_akurasi || [])
    .filter((p) => Number(p?.target) && Number.isFinite(Number(p?.terukur)))
    .map((p) => ({ target: Number(p.target), terukur: Number(p.terukur) }));

  if (presisi.length < 2) throw new Error("Minimal dua nilai replikasi untuk presisi.");
  if (!akurasi.length) throw new Error("Data akurasi (target vs terukur) wajib diisi.");

  const cvTarget = Number(data.cv_target);
  const biasTarget = Number(data.bias_target);
  if (!(cvTarget > 0)) throw new Error("CV target wajib diisi dan lebih dari 0.");
  if (!(biasTarget > 0)) throw new Error("Bias target wajib diisi dan lebih dari 0.");

  const h = hitungVerifikasi(presisi, akurasi);
  const lulus =
    h.cv !== null && h.cv <= cvTarget && h.bias !== null && Math.abs(h.bias) <= biasTarget;

  const { id } = await auditedWrite(base44, {
    tabel: "MethodVerification",
    aksi: data.id ? "update" : "create",
    id: data.id,
    me,
    data: {
      test_kode: data.test_kode,
      alat: teks(data.alat, 120),
      tanggal: data.tanggal || hariIniJakarta(),
      data_presisi: presisi,
      data_akurasi: akurasi,
      cv_hasil: bulat(h.cv, 2),
      cv_target: cvTarget,
      bias_hasil: bulat(h.bias, 2),
      bias_target: biasTarget,
      rentang_terverifikasi: teks(data.rentang_terverifikasi, 160),
      kesimpulan: lulus ? "lulus" : "tidak_lulus",
      catatan: teks(data.catatan, 600),
      petugas_email: me.email,
    },
  });
  return { id, ...h, kesimpulan: lulus ? "lulus" : "tidak_lulus" };
}