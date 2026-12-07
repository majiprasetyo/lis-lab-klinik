// Tinjauan manajemen (TKK 9).
import { auditedWrite } from "@/lib/lab.server";

function teks(v) {
  return String(v ?? "").trim();
}

export async function simpanReview(base44, data) {
  const me = await base44.auth.me();
  const agenda = (Array.isArray(data.agenda) ? data.agenda : [])
    .map((a) => ({ topik: teks(a?.topik), ringkasan: teks(a?.ringkasan) }))
    .filter((a) => a.topik || a.ringkasan);

  const payload = {
    tanggal: data.tanggal,
    periode: data.periode,
    peserta: teks(data.peserta),
    dipimpin_oleh: teks(data.dipimpin_oleh),
    agenda,
    keputusan: teks(data.keputusan),
    rencana_tindak_lanjut: teks(data.rencana_tindak_lanjut),
    notulen: teks(data.notulen),
    notulen_nama: teks(data.notulen_nama),
  };

  if (!payload.tanggal) throw new Error("Tanggal rapat wajib diisi");
  if (!payload.periode) throw new Error("Periode data wajib diisi");

  if (data.id) {
    return auditedWrite(base44, {
      tabel: "ManagementReview",
      aksi: "update",
      id: data.id,
      data: payload,
      me,
    });
  }
  return auditedWrite(base44, { tabel: "ManagementReview", aksi: "create", data: payload, me });
}