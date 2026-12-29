import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { FileDown, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Input } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { daftarAktif, daftarAktifSemua } from "@/lib/lab-api";
import { hariIniJakarta } from "@/lib/format";
import { labelAturan } from "@/lib/qc";
import { unduhRekapPmi } from "@/lib/pmi-pdf";

export const Route = createFileRoute("/_authed/rekap-pmi")({
  component: RekapPmiPage,
  head: () => ({ meta: [{ title: "Rekap PMI Bulanan · LIS Labkes Purwakarta" }] }),
});

function labelBulan(bulan) {
  const [y, m] = String(bulan).split("-").map(Number);
  if (!y || !m) return bulan;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function RekapPmiPage() {
  const [bulan, setBulan] = useState(() => hariIniJakarta().slice(0, 7));
  const [runs, setRuns] = useState([]);
  const [tests, setTests] = useState([]);
  const [tindakan, setTindakan] = useState([]);
  const [setting, setSetting] = useState(null);
  const [loading, setLoading] = useState(true);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [y, m] = bulan.split("-").map(Number);
      const akhir = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const from = `${bulan}-01`;
      const to = `${bulan}-${String(akhir).padStart(2, "0")}`;
      const [r, t, c, s] = await Promise.all([
        daftarAktifSemua(
          "QcRun",
          { tanggal: { $gte: from, $lte: to } },
          { sort: "tanggal" }
        ),
        daftarAktif("Test", {}, { limit: 500 }),
        daftarAktif("CorrectiveAction", { status: "terbuka" }, { limit: 500 }),
        daftarAktif("Setting", { kunci: "laboratorium" }, { limit: 1 }),
      ]);
      setRuns(r);
      setTests(t);
      setTindakan(c);
      setSetting(s[0] || null);
    } finally {
      setLoading(false);
    }
  }, [bulan]);

  useEffect(() => {
    muat();
  }, [muat]);

  const petaTest = useMemo(() => new Map(tests.map((t) => [t.kode, t])), [tests]);
  const petaRun = useMemo(() => new Map(runs.map((r) => [r.id, r])), [runs]);

  const terbukaPerTes = useMemo(() => {
    const m = new Map();
    tindakan.forEach((c) => {
      if (c.sumber !== "qc") return;
      const run = petaRun.get(c.sumber_id);
      if (!run) return;
      m.set(run.test_kode, (m.get(run.test_kode) || 0) + 1);
    });
    return m;
  }, [tindakan, petaRun]);

  const perBagian = useMemo(() => {
    const map = new Map();
    runs.forEach((r) => {
      const bagian = petaTest.get(r.test_kode)?.bagian || "Lainnya";
      const cur = map.get(bagian) || { bagian, run: 0, diterima: 0, ditolak: 0 };
      cur.run += 1;
      if (r.status === "diterima") cur.diterima += 1;
      if (r.status === "ditolak") cur.ditolak += 1;
      map.set(bagian, cur);
    });
    return [...map.values()]
      .map((b) => ({
        ...b,
        persenDiterima: b.run ? Math.round((b.diterima / b.run) * 1000) / 10 : 0,
        persenDitolak: b.run ? Math.round((b.ditolak / b.run) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.run - a.run);
  }, [runs, petaTest]);

  const perTes = useMemo(() => {
    const map = new Map();
    runs.forEach((r) => {
      const test = petaTest.get(r.test_kode);
      const cur =
        map.get(r.test_kode) ||
        {
          test_kode: r.test_kode,
          nama: test?.nama || r.test_kode,
          bagian: test?.bagian || "Lainnya",
          run: 0,
          diterima: 0,
          ditolak: 0,
          aturan: new Map(),
        };
      cur.run += 1;
      if (r.status === "diterima") cur.diterima += 1;
      if (r.status === "ditolak") cur.ditolak += 1;
      (r.aturan_dilanggar || []).forEach((a) => {
        cur.aturan.set(a, (cur.aturan.get(a) || 0) + 1);
      });
      map.set(r.test_kode, cur);
    });
    return [...map.values()]
      .map((t) => {
        const tersering = [...t.aturan.entries()].sort((a, b) => b[1] - a[1])[0];
        return {
          test_kode: t.test_kode,
          nama: t.nama,
          bagian: t.bagian,
          run: t.run,
          diterima: t.diterima,
          ditolak: t.ditolak,
          persenDiterima: t.run ? Math.round((t.diterima / t.run) * 1000) / 10 : 0,
          persenDitolak: t.run ? Math.round((t.ditolak / t.run) * 1000) / 10 : 0,
          aturan: tersering ? `${labelAturan(tersering[0])} (${tersering[1]}×)` : "",
          tindakanTerbuka: terbukaPerTes.get(t.test_kode) || 0,
        };
      })
      .sort((a, b) => b.run - a.run);
  }, [runs, petaTest, terbukaPerTes]);

  const totalDitolak = runs.filter((r) => r.status === "ditolak").length;

  function unduh() {
    unduhRekapPmi({
      kop: setting,
      periode: labelBulan(bulan),
      perBagian,
      perTes,
      tindakan: tindakan.map((c) => ({
        tanggal: c.tanggal || "",
        sumber: c.sumber || "",
        masalah: c.masalah || "",
        petugas: c.petugas_email || "",
      })),
    });
  }

  return (
    <div>
      <PageHeader
        title="Rekap PMI Bulanan"
        description="Jumlah run, persentase diterima/ditolak, aturan tersering, tindakan terbuka"
        actions={
          <Button
            size="sm"
            className="h-8 gap-1.5 text-[12px]"
            disabled={!runs.length}
            onClick={unduh}
          >
            <FileDown className="h-3.5 w-3.5" />
            Unduh PDF
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Bulan" className="w-[170px]">
          <Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} />
        </Field>
        <div className="ml-auto flex flex-wrap gap-2 pb-1 text-[11px]">
          <span className="rounded border border-border bg-white px-2 py-1">
            Run <span className="tnum font-bold">{runs.length}</span>
          </span>
          <span className="rounded border border-red-200 bg-red-50 px-2 py-1 text-red-700">
            Ditolak <span className="tnum font-bold">{totalDitolak}</span>
          </span>
          <span className="rounded border border-border bg-white px-2 py-1">
            Tindakan terbuka <span className="tnum font-bold">{tindakan.length}</span>
          </span>
        </div>
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Menyusun rekap {labelBulan(bulan)}…
        </p>
      ) : runs.length ? (
        <div className="space-y-3">
          <div className="rounded border border-border bg-card">
            <header className="border-b border-border px-3 py-2">
              <p className="text-[13px] font-bold">A. Rekap per bagian</p>
              <p className="text-[11px] text-muted-foreground">{labelBulan(bulan)}</p>
            </header>
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-2.5 py-1.5 font-semibold">Bagian</th>
                  <th className="px-2.5 py-1.5 text-right font-semibold">Run</th>
                  <th className="px-2.5 py-1.5 text-right font-semibold">Diterima</th>
                  <th className="px-2.5 py-1.5 text-right font-semibold">%</th>
                  <th className="px-2.5 py-1.5 text-right font-semibold">Ditolak</th>
                  <th className="px-2.5 py-1.5 text-right font-semibold">%</th>
                </tr>
              </thead>
              <tbody>
                {perBagian.map((b) => (
                  <tr key={b.bagian} className="border-b border-border last:border-0">
                    <td className="px-2.5 py-1.5 font-semibold">{b.bagian}</td>
                    <td className="tnum px-2.5 py-1.5 text-right">{b.run}</td>
                    <td className="tnum px-2.5 py-1.5 text-right">{b.diterima}</td>
                    <td className="tnum px-2.5 py-1.5 text-right">{b.persenDiterima}%</td>
                    <td className="tnum px-2.5 py-1.5 text-right text-red-700">{b.ditolak}</td>
                    <td className="tnum px-2.5 py-1.5 text-right text-red-700">
                      {b.persenDitolak}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded border border-border bg-card">
            <header className="border-b border-border px-3 py-2">
              <p className="text-[13px] font-bold">B. Rekap per pemeriksaan</p>
              <p className="text-[11px] text-muted-foreground">
                Aturan Westgard tersering dan tindakan perbaikan yang masih terbuka
              </p>
            </header>
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-2.5 py-1.5 font-semibold">Pemeriksaan</th>
                    <th className="px-2.5 py-1.5 font-semibold">Bagian</th>
                    <th className="px-2.5 py-1.5 text-right font-semibold">Run</th>
                    <th className="px-2.5 py-1.5 text-right font-semibold">% Diterima</th>
                    <th className="px-2.5 py-1.5 text-right font-semibold">% Ditolak</th>
                    <th className="px-2.5 py-1.5 font-semibold">Aturan tersering</th>
                    <th className="px-2.5 py-1.5 text-right font-semibold">Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {perTes.map((t) => (
                    <tr key={t.test_kode} className="border-b border-border last:border-0">
                      <td className="px-2.5 py-1.5 font-semibold">{t.nama}</td>
                      <td className="px-2.5 py-1.5">{t.bagian}</td>
                      <td className="tnum px-2.5 py-1.5 text-right">{t.run}</td>
                      <td className="tnum px-2.5 py-1.5 text-right">{t.persenDiterima}%</td>
                      <td className="tnum px-2.5 py-1.5 text-right text-red-700">
                        {t.persenDitolak}%
                      </td>
                      <td className="px-2.5 py-1.5 text-[11px]">{t.aturan || "—"}</td>
                      <td className="tnum px-2.5 py-1.5 text-right">
                        {t.tindakanTerbuka ? (
                          <span className="font-bold text-red-700">{t.tindakanTerbuka}</span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {tindakan.length ? (
            <div className="rounded border border-border bg-card">
              <header className="border-b border-border px-3 py-2">
                <p className="text-[13px] font-bold">C. Tindakan perbaikan terbuka</p>
              </header>
              <ul className="divide-y divide-border text-[12px]">
                {tindakan.slice(0, 20).map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
                    <span className="tnum text-[11px] text-muted-foreground">{c.tanggal}</span>
                    <span className="font-semibold uppercase text-[10px]">{c.sumber}</span>
                    <span className="min-w-0 flex-1 truncate">{c.masalah}</span>
                    <span className="text-[11px] text-muted-foreground">{c.petugas_email}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="rounded border border-dashed border-border px-3 py-8 text-center text-[13px] text-muted-foreground">
          Belum ada run QC pada {labelBulan(bulan)}.
        </p>
      )}
    </div>
  );
}