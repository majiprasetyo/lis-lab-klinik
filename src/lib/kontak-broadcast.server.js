// Daftar kontak pelanggan aktif untuk broadcast WhatsApp Business (admin).
// Hanya nama, nomor, dan frekuensi kunjungan yang keluar: tidak ada NIK, jenis pemeriksaan, atau hasil.
import { ambilSemua, ambilSemuaPerKunci } from "@/lib/ambil-semua.server";
import { catatAudit, wajibPetugas } from "@/lib/lab.server";
import { hpValid, namaBersapaan, normalisasiHp } from "@/lib/pasien";
import { normalisasiNomorWa, samarkanNomorWa } from "@/lib/whatsapp";
import { tanggalJakarta } from "@/lib/waktu";

const AKTIF = { is_deleted: { $ne: true } };

/** Nomor siap WhatsApp (628…); "" bila kosong, bukan nomor HP, atau isian asal seperti 081111111111. */
export function nomorBroadcast(noHp) {
  const hp = normalisasiHp(noHp);
  if (!hp || !hpValid(hp) || /(\d)\1{6,}/.test(hp)) return "";
  return normalisasiNomorWa(hp);
}

/** Tanggal (YYYY-MM-DD) `bulan` bulan sebelum `hariIni`; tanggal 31 dijepit ke akhir bulan. */
export function mundurBulan(hariIni, bulan) {
  const [y, m, d] = hariIni.split("-").map(Number);
  const akhir = new Date(Date.UTC(y, m - bulan, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 - bulan, Math.min(d, akhir))).toISOString().slice(0, 10);
}

/**
 * Susun kontak dari kunjungan. Beberapa order pada hari yang sama dihitung satu kunjungan.
 * Satu nomor hanya muncul sekali (keluarga sering memakai nomor yang sama): dipakai pasien tersering.
 */
export function susunKontak(tanggalPerPasien, pasien) {
  const perNomor = new Map();
  let tanpaNomor = 0;
  for (const p of pasien) {
    const nomor = nomorBroadcast(p.no_hp);
    if (!nomor) {
      tanpaNomor += 1;
      continue;
    }
    const tanggal = [...(tanggalPerPasien.get(p.id) || [])].sort();
    const k = {
      nama: namaBersapaan(p),
      nomor,
      kunjungan: tanggal.length,
      terakhir: tanggal.at(-1) || "",
      setuju: p.setuju_kirim_wa === true,
    };
    const ada = perNomor.get(nomor);
    if (!ada || urut(k, ada) < 0) perNomor.set(nomor, k);
  }
  return { kontak: [...perNomor.values()].sort(urut), tanpaNomor };
}

function urut(a, b) {
  return (
    b.kunjungan - a.kunjungan ||
    b.terakhir.localeCompare(a.terakhir) ||
    a.nama.localeCompare(b.nama)
  );
}

/** `ekspor: false` hanya memberi jumlah & contoh tersamar; daftar lengkap selalu tercatat di log audit. */
export async function kontakBroadcast(base44, { bulan, min_kunjungan, maks, hanya_setuju, ekspor, me }) {
  if (ekspor) wajibPetugas(me);
  const svc = base44.asServiceRole;
  const sejak = mundurBulan(tanggalJakarta(), bulan);

  const [order, lama] = await Promise.all([
    ambilSemua(
      svc.entities.Order,
      { tgl_order: { $gte: sejak }, status: { $ne: "batal" }, ...AKTIF },
      { fields: ["patient_id", "tgl_order"] }
    ),
    // Riwayat e-Labkesda menyimpan waktu UTC, jadi batasnya awal hari WIB.
    ambilSemua(
      svc.entities.RiwayatLama,
      { tgl_order: { $gte: new Date(`${sejak}T00:00:00+07:00`).toISOString() }, ...AKTIF },
      { fields: ["patient_id", "tgl_order"] }
    ),
  ]);

  const tanggalPerPasien = new Map();
  const catat = (id, tgl) => {
    if (!id || !tgl) return;
    if (!tanggalPerPasien.has(id)) tanggalPerPasien.set(id, new Set());
    tanggalPerPasien.get(id).add(tgl);
  };
  for (const o of order) catat(o.patient_id, String(o.tgl_order || "").slice(0, 10));
  for (const r of lama) catat(r.patient_id, tanggalJakarta(r.tgl_order));

  const sering = [...tanggalPerPasien].filter(([, t]) => t.size >= min_kunjungan).map(([id]) => id);
  const pasien = await ambilSemuaPerKunci(svc.entities.Patient, "id", sering, AKTIF, {
    fields: ["nama", "no_hp", "tgl_lahir", "jenis_kelamin", "status_perkawinan", "setuju_kirim_wa"],
  });

  const { kontak: semua, tanpaNomor } = susunKontak(tanggalPerPasien, pasien);
  const setuju = semua.filter((k) => k.setuju);
  const kontak = (hanya_setuju ? setuju : semua).slice(0, maks);
  const ringkasan = {
    sejak,
    cocok: semua.length,
    setuju: setuju.length,
    tanpa_nomor: tanpaNomor,
    jumlah: kontak.length,
  };

  if (!ekspor) {
    return {
      ...ringkasan,
      contoh: kontak.slice(0, 5).map((k) => ({ ...k, nomor: samarkanNomorWa(k.nomor) })),
    };
  }

  await catatAudit(svc, {
    tabel: "Patient",
    record_id: null,
    aksi: "ekspor",
    data_baru: {
      keterangan: "Ekspor kontak broadcast WhatsApp",
      jumlah: kontak.length,
      saringan: { bulan, min_kunjungan, maks, hanya_setuju },
    },
    user_email: me?.email || "",
    petugas: me?.petugas,
  });
  return { ...ringkasan, kontak };
}
