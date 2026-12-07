import { sisaHari } from "@/lib/format";

export const STATUS_ALAT = [
  { value: "aktif", label: "Aktif", tone: "green" },
  { value: "rusak", label: "Rusak", tone: "red" },
  { value: "kalibrasi", label: "Kalibrasi", tone: "yellow" },
  { value: "tidak_dipakai", label: "Tidak dipakai", tone: "gray" },
];

export function metaStatusAlat(v) {
  return STATUS_ALAT.find((s) => s.value === v) || { value: v, label: "—", tone: "gray" };
}

export const JENIS_LOG = [
  { value: "uji_fungsi_harian", label: "Uji fungsi harian", tone: "blue" },
  { value: "pemeliharaan_harian", label: "Pemeliharaan harian", tone: "blue" },
  { value: "pemeliharaan_berkala", label: "Pemeliharaan berkala", tone: "teal" },
  { value: "kalibrasi", label: "Kalibrasi", tone: "purple" },
  { value: "perbaikan", label: "Perbaikan", tone: "red" },
  { value: "validasi", label: "Validasi", tone: "yellow" },
  { value: "penarikan_vendor", label: "Penarikan vendor", tone: "gray" },
];

export function metaJenisLog(v) {
  return JENIS_LOG.find((j) => j.value === v) || { value: v, label: "—", tone: "gray" };
}

/** Jadwal berikutnya terdekat per alat (dari log yang punya jadwal_berikutnya). */
export function jadwalPerAlat(logs) {
  const peta = new Map();
  (logs || []).forEach((l) => {
    const jadwal = String(l.jadwal_berikutnya || "").slice(0, 10);
    if (!jadwal || !l.instrument_id) return;
    const lama = peta.get(l.instrument_id);
    if (!lama || jadwal > lama.jadwal) peta.set(l.instrument_id, { jadwal, log: l });
  });
  return peta;
}

/** Alat yang perlu perhatian: rusak, atau jadwal kalibrasi/pemeliharaan sudah lewat. */
export function alatBermasalah(alat, jadwal) {
  if (alat?.status === "rusak") return true;
  const sisa = sisaHari(jadwal);
  return sisa !== null && sisa < 0;
}

/** Daftar pengingat jatuh tempo ≤ 30 hari atau sudah lewat. */
export function pengingatAlat(instruments, logs) {
  const peta = jadwalPerAlat(logs);
  const out = [];
  (instruments || []).forEach((a) => {
    const j = peta.get(a.id);
    if (!j) return;
    const sisa = sisaHari(j.jadwal);
    if (sisa === null || sisa > 30) return;
    out.push({
      id: a.id,
      nama_alat: a.nama_alat,
      jenis: j.log.jenis,
      jadwal: j.jadwal,
      sisa,
      rusak: a.status === "rusak",
    });
  });
  return out.sort((x, y) => x.sisa - y.sisa);
}

export function teksJadwal(sisa) {
  if (sisa === null) return "Belum dijadwalkan";
  if (sisa < 0) return `Lewat ${Math.abs(sisa)} hari`;
  if (sisa === 0) return "Hari ini";
  return `${sisa} hari lagi`;
}