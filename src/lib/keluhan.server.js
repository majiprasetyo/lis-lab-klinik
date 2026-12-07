// Keluhan pelanggan (TKK 3.1) dan kaitannya dengan tindakan perbaikan.
import { auditedWrite } from "@/lib/lab.server";

function teks(v) {
  return String(v ?? "").trim();
}

export async function simpanKeluhan(base44, data) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;

  const payload = {
    tanggal: data.tanggal,
    sumber: data.sumber,
    saluran: data.saluran,
    isi_keluhan: teks(data.isi_keluhan),
    kategori: teks(data.kategori),
    ditangani_oleh: teks(data.ditangani_oleh),
    tindak_lanjut: teks(data.tindak_lanjut),
    tanggal_selesai: data.tanggal_selesai || null,
    status: data.status || "baru",
    corrective_action_id: teks(data.corrective_action_id),
    corrective_action_judul: "",
  };

  if (!payload.isi_keluhan) throw new Error("Isi keluhan wajib diisi");
  if (payload.status === "selesai" && !payload.tindak_lanjut) {
    throw new Error("Tindak lanjut wajib diisi sebelum keluhan ditandai selesai");
  }

  if (payload.corrective_action_id) {
    try {
      const tindakan = await svc.entities.CorrectiveAction.get(payload.corrective_action_id);
      payload.corrective_action_judul = tindakan?.masalah || "";
    } catch {
      payload.corrective_action_id = "";
    }
  }

  if (data.id) {
    return auditedWrite(base44, {
      tabel: "Complaint",
      aksi: "update",
      id: data.id,
      data: payload,
      me,
    });
  }
  return auditedWrite(base44, { tabel: "Complaint", aksi: "create", data: payload, me });
}