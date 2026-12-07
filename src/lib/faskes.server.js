// Nomor telepon faskes perujuk hasil koreksi petugas — menimpa nomor daftar (Maps).
import { auditedWrite } from "@/lib/lab.server";
import { kunciFaskes, telpDaftarFaskes } from "@/lib/fasyankes";

function barisDari(hasil) {
  return Array.isArray(hasil) ? hasil : hasil?.items || [];
}

/**
 * Simpan nomor baru bila berbeda dari nomor daftar maupun nomor tersimpan.
 * Mencatat petugas & waktu perubahan (juga masuk AuditLog).
 */
export async function catatKontakFaskes(base44, { me, nama, telp }) {
  const kunci = kunciFaskes(nama);
  const nomor = String(telp || "").trim();
  const daftar = telpDaftarFaskes(nama);
  if (!kunci || !nomor || nomor === daftar) return null;

  const svc = base44.asServiceRole;
  const ada = barisDari(
    await svc.entities.KontakFaskes.filter({ kunci, is_deleted: { $ne: true } }, { limit: 1 })
  )[0];
  const waktu = new Date().toISOString();
  const data = {
    nama_faskes: String(nama).trim(),
    telp: nomor,
    telp_daftar: daftar,
    diubah_oleh: me?.email || "",
    diubah_waktu: waktu,
  };

  if (ada) {
    if (ada.telp === nomor) return ada;
    return auditedWrite(base44, {
      tabel: "KontakFaskes",
      aksi: "update",
      id: ada.id,
      me,
      data: { ...data, jumlah_ubah: (ada.jumlah_ubah || 0) + 1 },
    });
  }

  return auditedWrite(base44, {
    tabel: "KontakFaskes",
    aksi: "create",
    me,
    data: { ...data, kunci, jumlah_ubah: 1 },
  });
}

/** Seluruh nomor terbaru (untuk ditampilkan di daftar pilihan faskes). */
export async function daftarKontakFaskes(base44) {
  const hasil = await base44.entities.KontakFaskes.filter(
    { is_deleted: { $ne: true } },
    { limit: 500 }
  );
  return barisDari(hasil).map((b) => ({
    kunci: b.kunci,
    nama_faskes: b.nama_faskes,
    telp: b.telp,
    diubah_oleh: b.diubah_oleh || "",
    diubah_waktu: b.diubah_waktu || "",
  }));
}