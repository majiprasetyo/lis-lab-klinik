import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { daftarAktif } from "@/lib/lab-api";
import { hariIniJakarta, statusMasaBerlaku } from "@/lib/format";
import { pengingatAlat } from "@/lib/alat";

export const BAGIAN_LIST = [
  "Hematologi",
  "Kimia Klinik",
  "Urinalisis",
  "Feses",
  "Imunoserologi",
  "Molekuler",
  "Mikrobiologi",
  "Toksikologi",
  "Pemeriksaan Umum",
];

const AWAL = {
  loading: true,
  categories: BAGIAN_LIST.map((nama) => ({ nama, total: 0, belum: 0 })),
  warnings: [],
  alatPerhatian: [],
  audit: [],
  totals: { test: 0, staff: 0, perhatian: 0, auditHariIni: 0 },
};

const TTL_MASTER_MS = 5 * 60 * 1000;
let cacheMaster = null;

async function muatMasterBeranda() {
  const sekarang = Date.now();
  if (cacheMaster && sekarang - cacheMaster.waktu < TTL_MASTER_MS) {
    return cacheMaster.data;
  }
  const [staff, tests, ranges, alat, logAlat] = await Promise.all([
    daftarAktif("Staff", {}, { sort: "nama", limit: 500 }),
    daftarAktif("Test", {}, { sort: "urutan", limit: 500 }),
    daftarAktif("ReferenceRange", {}, { limit: 500 }),
    daftarAktif("Instrument", {}, { limit: 500 }),
    // Hanya log yang memiliki jadwal berikutnya (melewati ribuan log uji fungsi harian).
    daftarAktif(
      "InstrumentLog",
      { jadwal_berikutnya: { $gt: "" } },
      { sort: "-tanggal", limit: 500 }
    ),
  ]);

  const kodeBelum = new Set();
  ranges.forEach((r) => {
    if (
      String(r.teks_rujukan || "")
        .toLowerCase()
        .includes("(belum ditetapkan)")
    ) {
      kodeBelum.add(r.test_kode);
    }
  });
  const kodePunyaRujukan = new Set(ranges.map((r) => r.test_kode));

  const categories = BAGIAN_LIST.map((nama) => {
    const daftar = tests.filter((t) => t.bagian === nama);
    const belum = daftar.filter(
      (t) => kodeBelum.has(t.kode) || !kodePunyaRujukan.has(t.kode)
    ).length;
    return { nama, total: daftar.length, belum };
  });

  const warnings = [];
  staff.forEach((s) => {
    const str = statusMasaBerlaku(s.str_berlaku);
    const sip = statusMasaBerlaku(s.sip_berlaku);
    if (str.level === "kedaluwarsa" || str.level === "segera") {
      warnings.push({
        id: `${s.id}-str`,
        nama: s.nama,
        jenis: "STR",
        tanggal: s.str_berlaku,
        sisa: str.sisa,
      });
    }
    if (sip.level === "kedaluwarsa" || sip.level === "segera") {
      warnings.push({
        id: `${s.id}-sip`,
        nama: s.nama,
        jenis: "SIP",
        tanggal: s.sip_berlaku,
        sisa: sip.sisa,
      });
    }
  });
  warnings.sort((a, b) => (a.sisa ?? 0) - (b.sisa ?? 0));

  const hasil = {
    categories,
    warnings,
    alatPerhatian: pengingatAlat(alat, logAlat),
    totalsMaster: {
      test: tests.length,
      staff: staff.length,
      perhatian: warnings.length,
    },
  };
  cacheMaster = { waktu: sekarang, data: hasil };
  return hasil;
}

export function useBerandaData() {
  const [state, setState] = useState(AWAL);

  useEffect(() => {
    let hidup = true;

    async function muat() {
      const [master, auditRes] = await Promise.all([
        muatMasterBeranda().catch(() => ({
          categories: AWAL.categories,
          warnings: [],
          alatPerhatian: [],
          totalsMaster: { test: 0, staff: 0, perhatian: 0 },
        })),
        Promise.all([
          base44.entities.AuditLog.filter({}, { sort: "-waktu", limit: 8 }),
          base44.entities.AuditLog.count({
            waktu: { $gte: `${hariIniJakarta()}T00:00:00` },
          }),
        ]).catch(() => [[], 0]),
      ]);

      const [resAudit, auditHariIni] = auditRes;
      const audit = Array.isArray(resAudit) ? resAudit : resAudit?.items || [];

      if (!hidup) return;
      setState({
        loading: false,
        categories: master.categories,
        warnings: master.warnings,
        alatPerhatian: master.alatPerhatian,
        audit,
        totals: {
          ...master.totalsMaster,
          auditHariIni: auditHariIni || 0,
        },
      });
    }

    muat();
    return () => {
      hidup = false;
    };
  }, []);

  return state;
}
