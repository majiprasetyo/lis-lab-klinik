// Register risiko (TKK 8): skor dan tingkat dihitung di server.
import { auditedWrite } from "@/lib/lab.server";
import { tingkatDariSkor } from "@/lib/mutu";

function teks(v) {
  return String(v ?? "").trim();
}

export async function simpanRisiko(base44, data) {
  const me = await base44.auth.me();
  const dampak = Number(data.dampak);
  const kemungkinan = Number(data.kemungkinan);
  if (!(dampak >= 1 && dampak <= 5) || !(kemungkinan >= 1 && kemungkinan <= 5)) {
    throw new Error("Dampak dan kemungkinan harus bernilai 1 sampai 5");
  }
  if (!teks(data.risiko)) throw new Error("Uraian risiko wajib diisi");

  const skor = dampak * kemungkinan;
  const payload = {
    proses: data.proses,
    risiko: teks(data.risiko),
    penyebab: teks(data.penyebab),
    dampak,
    kemungkinan,
    skor,
    tingkat: tingkatDariSkor(skor),
    pengendalian_saat_ini: teks(data.pengendalian_saat_ini),
    rencana_pengendalian: teks(data.rencana_pengendalian),
    pemilik_risiko: teks(data.pemilik_risiko),
    tenggat: data.tenggat || null,
    status: data.status || "terbuka",
    tanggal_review: data.tanggal_review || null,
  };

  if (data.id) {
    return auditedWrite(base44, { tabel: "Risk", aksi: "update", id: data.id, data: payload, me });
  }
  return auditedWrite(base44, { tabel: "Risk", aksi: "create", data: payload, me });
}