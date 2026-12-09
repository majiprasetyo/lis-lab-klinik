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

export function useBerandaData() {
  const [state, setState] = useState(AWAL);

  useEffect(() => {
    let hidup = true;

    async function muat() {
      let staff = [];
      let tests = [];
      let ranges = [];
      let alat = [];
      let logAlat = [];
      try {
        [staff, tests, ranges, alat, logAlat] = await Promise.all([
          daftarAktif("Staff", {}, { sort: "nama", limit: 500 }),
          daftarAktif("Test", {}, { sort: "urutan", limit: 500 }),
          daftarAktif("ReferenceRange", {}, { limit: 500 }),
          daftarAktif("Instrument", {}, { limit: 500 }),
          daftarAktif("InstrumentLog", {}, { sort: "-tanggal", limit: 2000 }),
        ]);
      } catch {
        staff = [];
        tests = [];
        ranges = [];
        alat = [];
        logAlat = [];
      }

      const kodeBelum = new Set();
      ranges.forEach((r) => {
        if (String(r.teks_rujukan || "").toLowerCase().includes("(belum ditetapkan)")) {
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

      let audit = [];
      let auditHariIni = 0;
      try {
        const res = await base44.entities.AuditLog.filter({}, { sort: "-waktu", limit: 8 });
        audit = Array.isArray(res) ? res : res?.items || [];
        auditHariIni = await base44.entities.AuditLog.count({
          waktu: { $gte: `${hariIniJakarta()}T00:00:00` },
        });
      } catch {
        audit = [];
        auditHariIni = 0;
      }

      if (!hidup) return;
      setState({
        loading: false,
        categories,
        warnings,
        alatPerhatian: pengingatAlat(alat, logAlat),
        audit,
        totals: {
          test: tests.length,
          staff: staff.length,
          perhatian: warnings.length,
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