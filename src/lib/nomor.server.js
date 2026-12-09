// Penomoran otomatis: rekam medis (RM-000001) dan nomor laboratorium (LK-YYMMDD-0001).
import { tanggalJakarta } from "@/lib/waktu";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

export async function nomorRm(svc) {
  const res = await svc.entities.Patient.list({ sort: "-no_rm", limit: 1 });
  const terakhir = daftar(res)[0]?.no_rm || "";
  const angka = Number(String(terakhir).replace(/\D/g, "")) || 0;
  return `RM-${String(angka + 1).padStart(6, "0")}`;
}

export async function nomorLab(svc, ref = new Date()) {
  const tgl = tanggalJakarta(ref).replace(/-/g, "");
  const prefix = `LK-${tgl.slice(2)}-`;
  // Cari nomor terakhir dengan awalan tanggal yang sama (bukan nomor terbesar global),
  // agar order bertanggal lain tidak membuat penghitung hari ini mulai ulang.
  const res = await svc.entities.Order.filter(
    { no_lab: { $regex: `^${prefix}` } },
    { sort: "-no_lab", limit: 1 }
  );
  const terakhir = daftar(res)[0]?.no_lab || "";
  const urut = terakhir.startsWith(prefix) ? Number(terakhir.slice(prefix.length)) || 0 : 0;
  return `${prefix}${String(urut + 1).padStart(4, "0")}`;
}