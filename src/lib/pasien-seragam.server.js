// Seragamkan huruf besar/kecil data pasien lama (admin).
import { rapikanAlamat } from "@/lib/jalan";
import { rapikanNama } from "@/lib/pasien";
import { rapikanWilayah } from "@/lib/wilayah";
import { catatAudit } from "@/lib/lab.server";

/** Perubahan yang perlu disimpan untuk satu pasien; kosong berarti sudah seragam. */
export function rapikanDataPasien(p = {}) {
  const patch = {};
  const nama = rapikanNama(p.nama).trim();
  if (nama !== String(p.nama ?? "")) patch.nama = nama;
  for (const k of ["alamat", "alamat_jalan", "domisili_alamat", "domisili_alamat_jalan"]) {
    const lama = String(p[k] ?? "");
    const baru = rapikanAlamat(lama);
    if (baru !== lama) patch[k] = baru;
  }
  for (const k of [
    "provinsi",
    "kabupaten",
    "kecamatan",
    "desa",
    "domisili_provinsi",
    "domisili_kabupaten",
    "domisili_kecamatan",
    "domisili_desa",
  ]) {
    const lama = String(p[k] ?? "");
    const baru = rapikanWilayah(lama);
    if (baru !== lama) patch[k] = baru;
  }
  return patch;
}

/** Rapikan nama & alamat semua pasien aktif sekaligus. */
export async function seragamkanPasien(base44, { me } = {}) {
  const svc = base44.asServiceRole;
  const perubahan = [];
  let total = 0;
  let cursor;

  for (;;) {
    const res = await svc.entities.Patient.filter(
      { is_deleted: { $ne: true } },
      cursor ? { limit: 200, cursor } : { limit: 200 }
    );
    const items = Array.isArray(res) ? res : res?.items || [];
    for (const p of items) {
      total += 1;
      const patch = rapikanDataPasien(p);
      if (Object.keys(patch).length) perubahan.push({ id: p.id, ...patch });
    }
    cursor = Array.isArray(res) ? null : res?.next_cursor;
    if (!cursor) break;
  }

  for (let i = 0; i < perubahan.length; i += 200) {
    await svc.entities.Patient.bulkUpdate(perubahan.slice(i, i + 200));
  }

  if (perubahan.length) {
    await catatAudit(svc, {
      tabel: "Patient",
      record_id: null,
      aksi: "update",
      data_baru: {
        keterangan: "Seragamkan data pasien lama",
        jumlah: perubahan.length,
        contoh: perubahan.slice(0, 10).map((p) => ({ id: p.id, nama: p.nama })),
      },
      user_email: me?.email || "",
    });
  }

  return { total, berubah: perubahan.length };
}