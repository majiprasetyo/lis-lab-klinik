// Pencarian cepat global (Ctrl+K): cari order (no. lab / nama / no. RM) & pasien (nama / no. RM / NIK / HP).
import { isDokter } from "@/lib/roles";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function ringkasOrder(o) {
  return {
    id: o.id,
    no_lab: o.no_lab || "",
    nama_pasien: o.nama_pasien || "",
    no_rm: o.no_rm || "",
    status: o.status || "",
    prioritas: o.prioritas || "rutin",
    tgl_permintaan: o.tgl_permintaan || o.tgl_order || "",
  };
}

function ringkasPasien(p) {
  return {
    id: p.id,
    no_rm: p.no_rm || "",
    nama: p.nama || "",
    nik: p.nik || "",
    tgl_lahir: p.tgl_lahir || "",
    jenis_kelamin: p.jenis_kelamin || "",
  };
}

/**
 * Cari cepat lintas Order dan Pasien untuk dialog Ctrl+K.
 * Mencocokkan awalan no_lab / no_rm / NIK langsung ke DB sekaligus 400 data terbaru
 * agar order lama tetap ketemu saat petugas mengetik nomor lab atau no. RM.
 */
export async function cariCepatGlobal(base44, { q } = {}) {
  const mentah = String(q || "").trim();
  const kata = mentah.toLowerCase();
  if (kata.length < 2) return { orders: [], patients: [] };

  const me = await base44.auth.me();
  const dokter = isDokter(me);
  const svc = base44.asServiceRole;
  const rx = escapeRegex(mentah.toUpperCase());
  const angka = mentah.replace(/\D/g, "");

  const janjiOrder = [
    svc.entities.Order.filter(
      { is_deleted: { $ne: true }, status: { $ne: "batal" } },
      { sort: "-created_date", limit: 400 },
    ).catch(() => []),
  ];
  // Pencocokan langsung awalan no_lab (mis. "LK-25...") untuk order lama di luar 400 terbaru.
  if (/^(lk|mcu)/i.test(mentah)) {
    janjiOrder.push(
      svc.entities.Order.filter(
        { is_deleted: { $ne: true }, no_lab: { $regex: `^${rx}` } },
        { sort: "-created_date", limit: 10 },
      ).catch(() => []),
    );
  }

  const janjiPasien = dokter
    ? []
    : [
        svc.entities.Patient.filter(
          { is_deleted: { $ne: true } },
          { sort: "-updated_date", limit: 400 },
        ).catch(() => []),
      ];
  if (!dokter && /^rm/i.test(mentah)) {
    janjiPasien.push(
      svc.entities.Patient.filter(
        { is_deleted: { $ne: true }, no_rm: { $regex: `^${rx}` } },
        { sort: "-updated_date", limit: 10 },
      ).catch(() => []),
    );
  } else if (!dokter && (angka.length === 16 || angka.length === 13)) {
    janjiPasien.push(
      svc.entities.Patient.filter(
        {
          is_deleted: { $ne: true },
          ...(angka.length === 16 ? { nik: angka } : { no_kartu_bpjs: angka }),
        },
        { limit: 5 },
      ).catch(() => []),
    );
  }

  const [hasilOrder, hasilPasien] = await Promise.all([
    Promise.all(janjiOrder),
    Promise.all(janjiPasien),
  ]);

  const orderMap = new Map();
  for (const batch of hasilOrder) {
    for (const o of daftar(batch)) {
      if (!o?.id || orderMap.has(o.id)) continue;
      const cocok = [o.no_lab, o.nama_pasien, o.no_rm].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(kata),
      );
      if (cocok) orderMap.set(o.id, ringkasOrder(o));
    }
  }

  const pasienMap = new Map();
  for (const batch of hasilPasien) {
    for (const p of daftar(batch)) {
      if (!p?.id || pasienMap.has(p.id)) continue;
      const cocok = [p.nama, p.no_rm, p.nik, p.no_hp, p.no_kartu_bpjs].some(
        (v) =>
          String(v || "")
            .toLowerCase()
            .includes(kata),
      );
      if (cocok) pasienMap.set(p.id, ringkasPasien(p));
    }
  }

  const orders = [...orderMap.values()]
    .sort((a, b) => {
      // Prioritaskan kecocokan awalan no_lab.
      const pa = a.no_lab.toLowerCase().startsWith(kata) ? 0 : 1;
      const pb = b.no_lab.toLowerCase().startsWith(kata) ? 0 : 1;
      return (
        pa - pb ||
        String(b.tgl_permintaan).localeCompare(String(a.tgl_permintaan))
      );
    })
    .slice(0, 6);

  const patients = [...pasienMap.values()]
    .sort((a, b) => {
      const pa =
        a.no_rm.toLowerCase().startsWith(kata) ||
        a.nama.toLowerCase().startsWith(kata)
          ? 0
          : 1;
      const pb =
        b.no_rm.toLowerCase().startsWith(kata) ||
        b.nama.toLowerCase().startsWith(kata)
          ? 0
          : 1;
      return pa - pb || a.nama.localeCompare(b.nama, "id");
    })
    .slice(0, 6);

  return { orders, patients };
}
