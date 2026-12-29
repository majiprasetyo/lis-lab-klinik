import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, FileDown, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Input, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { GrafikLj } from "@/components/qc/GrafikLj";
import { daftarAktif, daftarAktifSemua } from "@/lib/lab-api";
import { angka, formatTanggal, hariIniJakarta } from "@/lib/format";
import { bulat, metaStatusQc, statistik } from "@/lib/qc";
import { unduhGambar } from "@/lib/gambar";

export const Route = createFileRoute("/_authed/grafik-qc")({
  component: GrafikQcPage,
  head: () => ({ meta: [{ title: "Grafik Levey-Jennings · LIS Labkes Purwakarta" }] }),
});

function geser(tgl, hari) {
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

function GrafikQcPage() {
  const [bahan, setBahan] = useState([]);
  const [tests, setTests] = useState([]);
  const [pilih, setPilih] = useState("");
  const [from, setFrom] = useState(() => geser(hariIniJakarta(), -59));
  const [to, setTo] = useState(() => hariIniJakarta());
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mengunduh, setMengunduh] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    (async () => {
      const [b, t] = await Promise.all([
        daftarAktif("QcMaterial", {}, { sort: "test_kode", limit: 500 }),
        daftarAktif("Test", {}, { limit: 500 }),
      ]);
      setBahan(b);
      setTests(t);
      const aktif = b.find((x) => x.status_lot === "aktif") || b[0];
      if (aktif) setPilih(aktif.id);
    })();
  }, []);

  const muat = useCallback(async () => {
    if (!pilih) {
      setRuns([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const r = await daftarAktifSemua(
        "QcRun",
        { qc_material_id: pilih, tanggal: { $gte: from, $lte: to } },
        { sort: "waktu" }
      );
      setRuns(r);
    } finally {
      setLoading(false);
    }
  }, [pilih, from, to]);

  useEffect(() => {
    muat();
  }, [muat]);

  const petaTest = useMemo(() => new Map(tests.map((t) => [t.kode, t])), [tests]);
  const bahanAktif = useMemo(() => bahan.find((b) => b.id === pilih) || null, [bahan, pilih]);

  const dasar = useMemo(() => {
    if (!bahanAktif) return { mean: null, sd: null, pakaiLab: false };
    const pakaiLab =
      bahanAktif.status_lot === "aktif" &&
      Number(bahanAktif.mean_lab) &&
      Number(bahanAktif.sd_lab);
    return {
      mean: Number(pakaiLab ? bahanAktif.mean_lab : bahanAktif.mean_target),
      sd: Number(pakaiLab ? bahanAktif.sd_lab : bahanAktif.sd_target),
      pakaiLab,
    };
  }, [bahanAktif]);

  const st = useMemo(() => statistik(runs.map((r) => Number(r.nilai))), [runs]);

  async function unduh(jenis) {
    setMengunduh(jenis);
    try {
      const nama = `lj-${bahanAktif?.test_kode || "qc"}-L${bahanAktif?.level || ""}-${from}_${to}`;
      await unduhGambar(ref.current, nama, jenis);
    } finally {
      setMengunduh("");
    }
  }

  return (
    <div>
      <PageHeader
        title="Grafik Levey-Jennings"
        description="Titik berwarna sesuai status: hijau diterima, kuning peringatan, merah ditolak"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!runs.length || !!mengunduh}
              onClick={() => unduh("png")}
            >
              {mengunduh === "png" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Unduh PNG
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!runs.length || !!mengunduh}
              onClick={() => unduh("pdf")}
            >
              {mengunduh === "pdf" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileDown className="h-3.5 w-3.5" />
              )}
              Unduh PDF
            </Button>
          </>
        }
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Bahan / level" className="min-w-[260px] flex-1">
          <Select value={pilih} onChange={(e) => setPilih(e.target.value)}>
            <option value="">— Pilih bahan kontrol —</option>
            {bahan.map((b) => (
              <option key={b.id} value={b.id}>
                {petaTest.get(b.test_kode)?.nama || b.test_kode} · L{b.level} · lot {b.lot}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Dari" className="w-[140px]">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Sampai" className="w-[140px]">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Memuat data run…
        </p>
      ) : !bahanAktif ? (
        <p className="rounded border border-dashed border-border px-3 py-8 text-center text-[13px] text-muted-foreground">
          Pilih bahan kontrol untuk menampilkan grafik.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="rounded border border-border bg-white px-2 py-1">
              Run <span className="tnum font-bold">{st.n}</span>
            </span>
            <span className="rounded border border-border bg-white px-2 py-1">
              Mean periode{" "}
              <span className="tnum font-bold">{st.mean === null ? "—" : angka(st.mean, 2)}</span>
            </span>
            <span className="rounded border border-border bg-white px-2 py-1">
              SD periode{" "}
              <span className="tnum font-bold">{st.sd === null ? "—" : angka(st.sd, 3)}</span>
            </span>
            <span className="rounded border border-border bg-white px-2 py-1">
              CV <span className="tnum font-bold">{st.cv === null ? "—" : `${angka(st.cv, 2)}%`}</span>
            </span>
            <span className="rounded border border-border bg-white px-2 py-1">
              Evaluasi memakai{" "}
              <span className="font-bold">{dasar.pakaiLab ? "mean/SD lab" : "mean/SD target"}</span>
            </span>
            {bahanAktif.status_lot === "baseline" ? (
              <StatusBadge tone="yellow">Lot baseline — belum dikunci</StatusBadge>
            ) : null}
          </div>

          <div className="rounded border border-border bg-card">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
              <div>
                <p className="text-[13px] font-bold">
                  {petaTest.get(bahanAktif.test_kode)?.nama || bahanAktif.test_kode} · level{" "}
                  {bahanAktif.level}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {bahanAktif.alat || "tanpa alat"} · lot {bahanAktif.lot} ·{" "}
                  {formatTanggal(from)}–{formatTanggal(to)} · mean{" "}
                  {angka(dasar.mean, 2)} ± {angka(dasar.sd, 2)}
                </p>
              </div>
            </header>
            <div ref={ref} className="bg-white p-2">
              {runs.length ? (
                <GrafikLj runs={runs} mean={dasar.mean} sd={dasar.sd} tinggi={320} />
              ) : (
                <p className="px-3 py-10 text-center text-[12px] text-muted-foreground">
                  Belum ada run pada periode ini.
                </p>
              )}
            </div>
          </div>

          <div className="rounded border border-border bg-card">
            <header className="border-b border-border px-3 py-2">
              <p className="text-[13px] font-bold">Ringkasan periode</p>
              <p className="text-[11px] text-muted-foreground">
                n, mean, SD, dan CV% dihitung dari run pada rentang tanggal yang dipilih
              </p>
            </header>
            <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4">
              {[
                { label: "Jumlah run (n)", nilai: st.n },
                { label: "Mean", nilai: st.mean === null ? "—" : angka(st.mean, 3) },
                { label: "SD", nilai: st.sd === null ? "—" : angka(st.sd, 3) },
                { label: "CV%", nilai: st.cv === null ? "—" : `${angka(st.cv, 2)}%` },
              ].map((k) => (
                <div key={k.label} className="rounded border border-border bg-white px-2.5 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    {k.label}
                  </p>
                  <p className="tnum text-[15px] font-bold">{k.nilai}</p>
                </div>
              ))}
            </div>
          </div>

          {runs.some((r) => r.status !== "diterima") ? (
            <div className="rounded border border-border bg-card">
              <header className="border-b border-border px-3 py-2">
                <p className="text-[13px] font-bold">Run yang menyimpang</p>
              </header>
              <ul className="divide-y divide-border text-[12px]">
                {runs
                  .filter((r) => r.status !== "diterima")
                  .map((r) => {
                    const meta = metaStatusQc(r.status);
                    return (
                      <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
                        <span className="tnum text-[11px] text-muted-foreground">
                          {formatTanggal(r.tanggal || r.waktu)}
                        </span>
                        <span className="tnum font-semibold">{r.nilai}</span>
                        <span className="tnum text-[11px] text-muted-foreground">
                          z {bulat(r.zscore, 2) ?? "—"}
                        </span>
                        <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                        <span className="text-[11px] text-red-700">
                          {(r.aturan_dilanggar || []).join("; ") || "—"}
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}