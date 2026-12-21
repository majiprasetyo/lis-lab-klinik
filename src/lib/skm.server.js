// Survei Kepuasan Masyarakat (SKM) sesuai Permenpan RB Nomor 14 Tahun 2017.
// Endpoint pengisian (/skm) bersifat publik tanpa login (hanya data tersamar);
// endpoint rekap & pembuatan tautan order memerlukan login + cek peran.
import { canKasir, canLihatSkm, canRegister, canSerahHasil } from "@/lib/roles";
import { hitungUsiaTahun, targetSampelMorganKrejcie } from "@/lib/skm";
import { samarkanNama } from "@/lib/cetak.server";
import { tanggalJakarta } from "@/lib/waktu";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function tokenSkmBaru() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
}

function jamJakarta(tgl = new Date()) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(tgl);
}

async function ambilSettingLab(svc) {
  return (
    daftar(
      await svc.entities.Setting.filter(
        { kunci: "laboratorium", is_deleted: { $ne: true } },
        { limit: 1 }
      ).catch(() => [])
    )[0] || null
  );
}

/**
 * Cari Order dari kode publik: bisa berasal dari Order.token_skm,
 * atau token verifikasi PrintLog / Payment / SuratKeterangan.
 */
async function cariOrderDariKode(svc, kode) {
  const k = String(kode || "").trim();
  if (!k) return null;

  const dariOrder = daftar(
    await svc.entities.Order.filter({ token_skm: k, is_deleted: { $ne: true } }, { limit: 1 })
  )[0];
  if (dariOrder) return dariOrder;

  const [log, bayar, surat] = await Promise.all([
    svc.entities.PrintLog.filter({ token_verifikasi: k, is_deleted: { $ne: true } }, { limit: 1 })
      .then((r) => daftar(r)[0] || null)
      .catch(() => null),
    svc.entities.Payment.filter({ token_verifikasi: k, is_deleted: { $ne: true } }, { limit: 1 })
      .then((r) => daftar(r)[0] || null)
      .catch(() => null),
    svc.entities.SuratKeterangan.filter(
      { token_verifikasi: k, is_deleted: { $ne: true } },
      { limit: 1 }
    )
      .then((r) => daftar(r)[0] || null)
      .catch(() => null),
  ]);

  const orderId = log?.order_id || bayar?.order_id || surat?.order_id || "";
  if (!orderId) return null;
  const order = await svc.entities.Order.get(orderId).catch(() => null);
  return order && !order.is_deleted ? order : null;
}

/**
 * Muat konteks publik halaman /skm (tanpa login).
 * Bila kode kunjungan valid, mengembalikan profil tersamar untuk auto-isi kuesioner.
 */
export async function muatKonteksSkm(base44, { kode } = {}) {
  const svc = base44.asServiceRole;
  const setting = await ambilSettingLab(svc);
  const namaLab =
    String(setting?.nama_laboratorium || "").trim() ||
    String(setting?.kop_3 || "").trim() ||
    "UPTD Laboratorium Kesehatan Kabupaten Purwakarta";

  const dasar = {
    nama_lab: namaLab,
    kop_1: setting?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA",
    kop_2: setting?.kop_2 || "DINAS KESEHATAN",
    kunjungan: null,
  };

  if (!kode) return dasar;
  const order = await cariOrderDariKode(svc, kode);
  if (!order) return dasar;

  const [patient, sudahAda] = await Promise.all([
    order.patient_id ? svc.entities.Patient.get(order.patient_id).catch(() => null) : null,
    svc.entities.SkmResponse.filter(
      { order_id: order.id, is_deleted: { $ne: true } },
      { limit: 1 }
    )
      .then((r) => daftar(r).length > 0)
      .catch(() => false),
  ]);

  const jenisKelamin = patient?.jenis_kelamin || order.jenis_kelamin || "";
  const tglLahir = patient?.tgl_lahir || order.tgl_lahir || "";
  const usia = hitungUsiaTahun(tglLahir);

  return {
    ...dasar,
    kunjungan: {
      no_lab: order.no_lab || "",
      nama_samaran: samarkanNama(order.nama_pasien || ""),
      jenis_kelamin: jenisKelamin === "L" || jenisKelamin === "P" ? jenisKelamin : "",
      usia,
      jenis_layanan: order.bagian
        ? `Pemeriksaan Laboratorium (${order.bagian})`
        : "Pemeriksaan Laboratorium Klinik",
      sudah_isi: sudahAda,
    },
  };
}

/** Simpan respon SKM dari halaman publik /skm (tanpa login). */
export async function kirimSkm(base44, data) {
  const svc = base44.asServiceRole;
  const now = new Date();
  let orderId = "";
  let noLab = "";

  if (data.kode) {
    const order = await cariOrderDariKode(svc, data.kode);
    if (order) {
      const sudah = daftar(
        await svc.entities.SkmResponse.filter(
          { order_id: order.id, is_deleted: { $ne: true } },
          { limit: 1 }
        )
      );
      if (sudah.length) {
        throw new Error(
          "Survei untuk kunjungan ini sudah pernah diisi. Terima kasih atas partisipasi Anda."
        );
      }
      orderId = order.id;
      noLab = order.no_lab || "";
    }
  }

  const created = await svc.entities.SkmResponse.create({
    waktu_survei: now.toISOString(),
    tanggal: tanggalJakarta(now),
    jam_survei: jamJakarta(now),
    order_id: orderId,
    no_lab: noLab,
    sumber: data.sumber || "qr_umum",
    jenis_kelamin: data.jenis_kelamin,
    usia: data.usia,
    pendidikan: data.pendidikan,
    pekerjaan: data.pekerjaan,
    pekerjaan_lainnya:
      data.pekerjaan === "LAINNYA" ? String(data.pekerjaan_lainnya || "").trim() : "",
    jenis_layanan: String(data.jenis_layanan || "Pemeriksaan Laboratorium Klinik").trim(),
    u1: data.u1,
    u2: data.u2,
    u3: data.u3,
    u4: data.u4,
    u5: data.u5,
    u6: data.u6,
    u7: data.u7,
    u8: data.u8,
    u9: data.u9,
    saran: String(data.saran || "").trim(),
  });

  return { id: created.id, ok: true };
}

/** Siapkan token survei unik & nomor HP pasien untuk dibagikan lewat WhatsApp di Serah Hasil. */
export async function siapkanTautanSkm(base44, { order_id }) {
  const me = await base44.auth.me();
  const boleh = canSerahHasil(me) || canRegister(me) || canKasir(me) || canLihatSkm(me);
  if (!boleh) {
    throw Object.assign(new Error("Anda tidak berwenang menyiapkan tautan SKM."), { status: 403 });
  }

  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id).catch(() => null);
  if (!order || order.is_deleted) {
    throw Object.assign(new Error("Order tidak ditemukan."), { status: 404 });
  }

  let token = String(order.token_skm || "").trim();
  if (!token) {
    token = tokenSkmBaru();
    await svc.entities.Order.update(order.id, { token_skm: token });
  }

  const [patient, setting, sudahAda] = await Promise.all([
    order.patient_id ? svc.entities.Patient.get(order.patient_id).catch(() => null) : null,
    ambilSettingLab(svc),
    svc.entities.SkmResponse.filter(
      { order_id: order.id, is_deleted: { $ne: true } },
      { limit: 1 }
    )
      .then((r) => daftar(r).length > 0)
      .catch(() => false),
  ]);

  return {
    token,
    no_hp: String(patient?.no_hp || "").trim(),
    nama_pasien: order.nama_pasien || "",
    no_lab: order.no_lab || "",
    nama_lab:
      String(setting?.nama_laboratorium || "").trim() ||
      String(setting?.kop_3 || "").trim() ||
      "UPTD Laboratorium Kesehatan Kabupaten Purwakarta",
    sudah_isi: sudahAda,
  };
}

/** Rekap SKM/IKM dalam rentang tanggal + populasi kunjungan untuk target Morgan & Krejcie. */
export async function rekapSkm(base44, { from, to }) {
  const me = await base44.auth.me();
  if (!canLihatSkm(me)) {
    throw Object.assign(new Error("Anda tidak berwenang melihat rekap SKM."), { status: 403 });
  }

  const svc = base44.asServiceRole;
  const mulai = new Date(`${from}T00:00:00+07:00`).toISOString();
  const selesai = new Date(`${to}T23:59:59.999+07:00`).toISOString();

  const [rows, orders, setting] = await Promise.all([
    svc.entities.SkmResponse.filter(
      { tanggal: { $gte: from, $lte: to }, is_deleted: { $ne: true } },
      { sort: "-waktu_survei", limit: 2000 }
    ).then(daftar),
    svc.entities.Order.filter(
      {
        tgl_permintaan: { $gte: mulai, $lte: selesai },
        status: { $ne: "batal" },
        is_deleted: { $ne: true },
      },
      { limit: 2000 }
    ).then(daftar),
    ambilSettingLab(svc),
  ]);

  const populasi = orders.length;
  return {
    rows,
    populasi,
    target_sampel: targetSampelMorganKrejcie(populasi),
    setting,
  };
}
