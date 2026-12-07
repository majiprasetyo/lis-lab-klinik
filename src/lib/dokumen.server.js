// Dokumen terkendali (MI 1) dan bukti sosialisasi (MI 1.1).
import { auditedWrite } from "@/lib/lab.server";

function teks(v) {
  return String(v ?? "").trim();
}

export async function simpanDokumen(base44, data) {
  const me = await base44.auth.me();
  const payload = {
    jenis: data.jenis,
    judul: teks(data.judul),
    nomor_dokumen: teks(data.nomor_dokumen),
    revisi_ke: teks(data.revisi_ke),
    tanggal_terbit: data.tanggal_terbit || null,
    tanggal_berlaku: data.tanggal_berlaku || null,
    tanggal_review_berikut: data.tanggal_review_berikut || null,
    disahkan_oleh: teks(data.disahkan_oleh),
    unit: teks(data.unit),
    berkas: teks(data.berkas),
    berkas_nama: teks(data.berkas_nama),
    status: data.status || "draf",
    dokumen_pengganti: teks(data.dokumen_pengganti),
  };
  if (!payload.judul) throw new Error("Judul dokumen wajib diisi");
  if (!payload.nomor_dokumen) throw new Error("Nomor dokumen wajib diisi");

  if (data.id) {
    return auditedWrite(base44, {
      tabel: "ControlledDocument",
      aksi: "update",
      id: data.id,
      data: payload,
      me,
    });
  }
  return auditedWrite(base44, { tabel: "ControlledDocument", aksi: "create", data: payload, me });
}

export async function akuiDokumen(base44, { document_id }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const dokumen = await svc.entities.ControlledDocument.get(document_id);
  if (!dokumen || dokumen.is_deleted) throw new Error("Dokumen tidak ditemukan");

  const ada = await svc.entities.DocumentAcknowledgement.filter(
    { document_id, staff_email: me.email, is_deleted: { $ne: true } },
    { limit: 1 }
  );
  const sudah = Array.isArray(ada) ? ada : ada?.items || [];
  if (sudah.length) return { sudah: true, waktu: sudah[0].waktu };

  const hasil = await auditedWrite(base44, {
    tabel: "DocumentAcknowledgement",
    aksi: "create",
    data: {
      document_id,
      document_judul: dokumen.judul,
      staff_email: me.email,
      staff_nama: me.full_name || me.email,
      waktu: new Date().toISOString(),
    },
    me,
  });
  return { sudah: true, waktu: new Date().toISOString(), id: hasil.id };
}

export async function daftarBacaDokumen(base44, { document_id }) {
  const svc = base44.asServiceRole;
  const [ack, users] = await Promise.all([
    svc.entities.DocumentAcknowledgement.filter(
      { document_id, is_deleted: { $ne: true } },
      { sort: "-waktu", limit: 500 }
    ),
    svc.entities.User.list(),
  ]);

  const sudah = (Array.isArray(ack) ? ack : ack?.items || []).map((a) => ({
    email: a.staff_email,
    nama: a.staff_nama || a.staff_email,
    waktu: a.waktu,
  }));
  const peta = new Set(sudah.map((s) => String(s.email).toLowerCase()));
  const pengguna = Array.isArray(users) ? users : users?.items || [];
  const belum = pengguna
    .filter((u) => u.lab_role)
    .filter((u) => !peta.has(String(u.email).toLowerCase()))
    .map((u) => ({ email: u.email, nama: u.full_name || u.email }))
    .sort((a, b) => String(a.nama).localeCompare(String(b.nama), "id"));

  return { sudah, belum };
}