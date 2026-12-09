// Cetak hasil: catat setiap cetakan (termasuk cetak ulang) dan siapkan
// data lembar hasil A4 beserta token verifikasi publik.
import { auditedWrite } from "@/lib/lab.server";
import { bolehSelesaikan } from "@/lib/selesai.server";
import { teksHasil } from "@/lib/hasil";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function tolakAkses(pesan) {
  return Object.assign(new Error(pesan), { status: 403 });
}

function tokenAcak() {
  return crypto.randomUUID().replace(/-/g, "");
}

/** Samarkan nama untuk halaman verifikasi publik: "M*** A*** P***". */
export function samarkanNama(nama) {
  const kata = String(nama || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!kata.length) return "—";
  return kata.map((k) => `${k[0].toUpperCase()}***`).join(" ");
}

async function settingLab(svc) {
  const rows = daftar(
    await svc.entities.Setting.filter(
      { kunci: "laboratorium", is_deleted: { $ne: true } },
      { limit: 1 }
    )
  );
  return rows[0] || null;
}

async function petaStaff(svc, emails) {
  const uniq = [...new Set((emails || []).filter(Boolean))];
  if (!uniq.length) return {};
  const rows = daftar(
    await svc.entities.Staff.filter(
      { user_email: { $in: uniq }, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  return Object.fromEntries(rows.map((s) => [s.user_email, s]));
}

function namaPetugas(peta, email) {
  if (!email) return "—";
  const s = peta[email];
  return s?.nama ? `${s.nama}${s.no_sip ? ` · SIP ${s.no_sip}` : ""}` : email;
}

/** Seluruh data yang dibutuhkan lembar hasil satu order. */
export async function muatCetak(base44, { order_id }) {
  const me = await base44.auth.me();
  if (!me) throw tolakAkses("Anda harus masuk terlebih dahulu.");
  const svc = base44.asServiceRole;

  const order = await svc.entities.Order.get(order_id);
  const [items, hasilSemua, specimens, laporan, revisi, setting, logs] = await Promise.all([
    svc.entities.OrderItem.filter({ order_id, is_deleted: { $ne: true } }, { sort: "bagian", limit: 200 }),
    svc.entities.Result.filter({ order_id, is_deleted: { $ne: true } }, { sort: "-versi", limit: 400 }),
    svc.entities.Specimen.filter({ order_id, is_deleted: { $ne: true } }, { limit: 100 }),
    svc.entities.CriticalReport.filter({ order_id, is_deleted: { $ne: true } }, { limit: 200 }),
    svc.entities.ResultRevision.filter({ order_id, is_deleted: { $ne: true } }, { limit: 200 }),
    settingLab(svc),
    svc.entities.PrintLog.filter(
      { order_id, is_deleted: { $ne: true } },
      { sort: "-waktu_cetak", limit: 100 }
    ),
  ]);

  const patient = order.patient_id
    ? await svc.entities.Patient.get(order.patient_id).catch(() => null)
    : null;

  const daftarItem = daftar(items);
  const kodes = [...new Set(daftarItem.map((i) => i.test_kode).filter(Boolean))];
  const tests = kodes.length
    ? daftar(
        await svc.entities.Test.filter(
          { kode: { $in: kodes }, is_deleted: { $ne: true } },
          { limit: 500 }
        )
      )
    : [];
  const petaTest = Object.fromEntries(tests.map((t) => [t.kode, t]));

  const aktif = daftar(hasilSemua).filter((h) => h.status !== "direvisi");
  const perItem = new Map();
  aktif.forEach((h) => {
    const ada = perItem.get(h.order_item_id);
    if (!ada || (h.versi || 1) > (ada.versi || 1)) perItem.set(h.order_item_id, h);
  });

  const daftarHasil = [...perItem.values()];
  const staffPerEmail = await petaStaff(svc, [
    ...daftarHasil.map((h) => h.pemeriksa_email),
    ...daftarHasil.map((h) => h.verifikator_email),
    ...daftarHasil.map((h) => h.validator_email),
  ]);

  const log = daftar(logs);

  return {
    order,
    patient,
    setting,
    items: daftarItem.map((it) => {
      const hasil = perItem.get(it.id) || null;
      const test = petaTest[it.test_kode] || null;
      return {
        id: it.id,
        test_kode: it.test_kode,
        test_nama: it.test_nama,
        bagian: it.bagian || "Lain-lain",
        lab_rujukan: it.lab_rujukan || "",
        metode: test?.metode || "",
        tes_narkoba: !!test?.tes_narkoba,
        dasar_surat: Array.isArray(test?.dasar_surat) ? test.dasar_surat : [],
        hasil: hasil
          ? {
              id: hasil.id,
              status: hasil.status || "",
              nilai: teksHasil(hasil),
              satuan: hasil.satuan || "",
              flag: hasil.flag || "",
              is_kritis: !!hasil.is_kritis,
              rujukan: hasil.teks_rujukan_dipakai || "",
              catatan: hasil.catatan || "",
              versi: hasil.versi || 1,
              pemeriksa: namaPetugas(staffPerEmail, hasil.pemeriksa_email),
              verifikator: namaPetugas(staffPerEmail, hasil.verifikator_email),
              validator: namaPetugas(staffPerEmail, hasil.validator_email),
              validator_nama: staffPerEmail[hasil.validator_email]?.nama || hasil.validator_email || "—",
              waktu_validasi: hasil.waktu_validasi || "",
            }
          : null,
      };
    }),
    specimens: daftar(specimens),
    laporan: daftar(laporan),
    revisi: daftar(revisi).sort((a, b) => (b.versi_baru || 0) - (a.versi_baru || 0)),
    jumlahCetak: log.length,
    printTerakhir: log[0] || null,
  };
}

/** Catat satu cetakan (termasuk cetak ulang) dan terbitkan token verifikasi. */
export async function catatCetak(base44, { order_id }) {
  const me = await base44.auth.me();
  if (!me) throw tolakAkses("Anda harus masuk terlebih dahulu.");
  const svc = base44.asServiceRole;

  const order = await svc.entities.Order.get(order_id);
  if (!["selesai", "diserahkan"].includes(order.status)) {
    throw new Error("Hasil hanya dapat dicetak bila order sudah selesai divalidasi.");
  }
  const cek = await bolehSelesaikan(svc, order_id);
  if (!cek.ok) throw new Error(`Hasil belum dapat dicetak: ${cek.alasan}`);

  const logs = daftar(
    await svc.entities.PrintLog.filter(
      { order_id, is_deleted: { $ne: true } },
      { sort: "-waktu_cetak", limit: 200 }
    )
  );
  const now = new Date().toISOString();
  const token = tokenAcak();

  await auditedWrite(base44, {
    tabel: "PrintLog",
    aksi: "create",
    me,
    data: {
      order_id,
      no_lab: order.no_lab,
      versi_cetak: logs.length + 1,
      token_verifikasi: token,
      dicetak_oleh_email: me.email,
      waktu_cetak: now,
    },
  });

  return { token, versi_cetak: logs.length + 1, waktu_cetak: now, oleh: me.email };
}

/** Halaman publik: keaslian satu lembar hasil berdasarkan token cetak. */
export async function verifikasiCetak(base44, { kode }) {
  const svc = base44.asServiceRole;
  const logs = daftar(
    await svc.entities.PrintLog.filter(
      { token_verifikasi: kode, is_deleted: { $ne: true } },
      { limit: 1 }
    )
  );
  const log = logs[0];
  if (!log) return null;

  const order = await svc.entities.Order.get(log.order_id).catch(() => null);
  if (!order) return null;

  const hasil = daftar(
    await svc.entities.Result.filter(
      { order_id: order.id, is_deleted: { $ne: true }, status: "divalidasi" },
      { sort: "-waktu_validasi", limit: 300 }
    )
  );
  const revisi = daftar(
    await svc.entities.ResultRevision.filter(
      { order_id: order.id, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );

  const waktuValidasi = hasil
    .map((h) => h.waktu_validasi)
    .filter(Boolean)
    .sort()
    .pop();
  const validatorEmail = hasil.find((h) => h.validator_email)?.validator_email || "";
  const peta = await petaStaff(svc, [validatorEmail]);
  const sesudah = revisi.filter(
    (r) => r.waktu && log.waktu_cetak && String(r.waktu) > String(log.waktu_cetak)
  );

  return {
    no_lab: order.no_lab,
    nama_samaran: samarkanNama(order.nama_pasien),
    waktu_validasi: waktuValidasi || "",
    validator_nama: peta[validatorEmail]?.nama || validatorEmail || "—",
    versi_cetak: log.versi_cetak || 1,
    waktu_cetak: log.waktu_cetak || "",
    status: sesudah.length ? "revisi" : "asli",
    jumlah_revisi: sesudah.length,
  };
}