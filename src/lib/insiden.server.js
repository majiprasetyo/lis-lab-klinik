// Laporan insiden keselamatan pasien (TKK 10.1).
// Laporan anonim: email pelapor tidak disimpan dan jejak audit tidak memuat identitas.
import { auditedWrite, catatAudit } from "@/lib/lab.server";
import { hariIniJakarta } from "@/lib/format";
import { gradingDariSkor, skorRisiko } from "@/lib/mutu";

function teks(v) {
  return String(v ?? "").trim();
}

export async function simpanInsiden(base44, data) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;

  const dampak = Number(data.dampak) || 3;
  const kemungkinan = Number(data.kemungkinan) || 3;
  const skor = skorRisiko(dampak, kemungkinan);

  const payload = {
    jenis: data.jenis,
    tanggal_kejadian: data.tanggal_kejadian,
    lokasi: teks(data.lokasi),
    kronologi: teks(data.kronologi),
    tindakan_segera: teks(data.tindakan_segera),
    akibat: teks(data.akibat),
    dampak,
    kemungkinan,
    skor,
    grading_risiko: gradingDariSkor(skor),
    status: "dilaporkan",
  };

  if (!payload.kronologi) throw new Error("Kronologi kejadian wajib diisi");
  if (!payload.lokasi) throw new Error("Lokasi kejadian wajib diisi");

  if (data.anonim) {
    const record = await svc.entities.Incident.create({
      ...payload,
      anonim: true,
      pelapor_email: "",
      is_deleted: false,
    });
    await catatAudit(svc, {
      tabel: "Incident",
      record_id: record.id,
      aksi: "create",
      data_baru: {
        jenis: payload.jenis,
        tanggal_kejadian: payload.tanggal_kejadian,
        lokasi: payload.lokasi,
        anonim: true,
      },
      user_email: "",
    });
    return { id: record.id, anonim: true };
  }

  const hasil = await auditedWrite(base44, {
    tabel: "Incident",
    aksi: "create",
    data: { ...payload, anonim: false, pelapor_email: me.email },
    me,
  });
  return { id: hasil.id, anonim: false };
}

export async function perbaruiInsiden(base44, data) {
  const me = await base44.auth.me();
  const boleh = me?.role === "admin" || ["admin", "mutu", "pimpinan"].includes(me?.lab_role);
  if (!boleh) {
    throw Object.assign(
      new Error("Hanya petugas mutu, admin, atau pimpinan yang dapat mengolah laporan insiden"),
      { status: 403 }
    );
  }

  const payload = {
    status: data.status,
    hasil_investigasi: teks(data.hasil_investigasi),
    rencana_perbaikan: teks(data.rencana_perbaikan),
    tanggal_selesai: data.tanggal_selesai || null,
    petugas_email: teks(data.petugas_email) || me.email,
  };

  if (payload.status === "selesai") {
    if (!payload.hasil_investigasi) {
      throw new Error("Hasil investigasi wajib diisi sebelum insiden ditandai selesai");
    }
    if (!payload.tanggal_selesai) payload.tanggal_selesai = hariIniJakarta();
  }

  return auditedWrite(base44, {
    tabel: "Incident",
    aksi: "update",
    id: data.id,
    data: payload,
    me,
  });
}