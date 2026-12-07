import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, LineChart, Loader2, Plus, Save } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Input, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { BarisQc } from "@/components/qc/BarisQc";
import { FormTindakan } from "@/components/qc/FormTindakan";
import { useAuth } from "@/lib/AuthContext";
import { canInputQc } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatJam, formatTanggal, hariIniJakarta } from "@/lib/format";
import { labelAturan, metaStatusQc } from "@/lib/qc";
import { simpanQcHarianFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/qc")({
  component: QcPage,
  head: () => ({ meta: [{ title: "Input QC Harian · LIS Labkes Purwakarta" }] }),
});

function QcPage() {
  const { user } = useAuth();
  const boleh = canInputQc(user);
  const simpan = useServerFn(simpanQcHarianFn);

  const [tanggal, setTanggal] = useState(() => hariIniJakarta());
  const [alat, setAlat] = useState("");
  const [bahan, setBahan] = useState([]);
  const [tests, setTests] = useState([]);
  const [runs, setRuns] = useState([]);
  const [tindakan, setTindakan] = useState([]);
  const [form, setForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tindakanOpen, setTindakanOpen] = useState(false);
  const [awalTindakan, setAwalTindakan] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [b, t, r, ca] = await Promise.all([
        daftarAktif("QcMaterial", {}, { sort: "test_kode", limit: 500 }),
        daftarAktif("Test", {}, { limit: 500 }),
        daftarAktif("QcRun", { tanggal }, { sort: "-waktu", limit: 500 }),
        daftarAktif("CorrectiveAction", { sumber: "qc" }, { sort: "-created_date", limit: 300 }),
      ]);
      setBahan(b);
      setTests(t);
      setRuns(r);
      setTindakan(ca);
    } finally {
      setLoading(false);
    }
  }, [tanggal]);

  useEffect(() => {
    muat();
  }, [muat]);

  const petaTest = useMemo(() => new Map(tests.map((t) => [t.kode, t])), [tests]);

  const daftarAlat = useMemo(
    () => [...new Set(bahan.map((m) => m.alat).filter(Boolean))].sort(),
    [bahan]
  );

  const tampil = useMemo(() => {
    return bahan
      .filter((m) => m.status_lot !== "selesai")
      .filter((m) => (alat ? m.alat === alat : true))
      .filter((m) => petaTest.get(m.test_kode)?.tipe_hasil !== "kualitatif")
      .sort((a, b) => {
        const na = petaTest.get(a.test_kode)?.nama || a.test_kode;
        const nb = petaTest.get(b.test_kode)?.nama || b.test_kode;
        if (na !== nb) return String(na).localeCompare(String(nb), "id");
        return String(a.level).localeCompare(String(b.level));
      });
  }, [bahan, alat, petaTest]);

  const petaRun = useMemo(() => {
    const m = new Map();
    runs.forEach((r) => {
      const ada = m.get(r.qc_material_id);
      if (!ada || String(r.waktu) > String(ada.waktu)) m.set(r.qc_material_id, r);
    });
    return m;
  }, [runs]);

  const petaTindakan = useMemo(() => {
    const m = new Map();
    tindakan.forEach((c) => {
      if (c.sumber_id) m.set(c.sumber_id, c);
    });
    return m;
  }, [tindakan]);

  const ringkas = useMemo(() => {
    const diterima = runs.filter((r) => r.status === "diterima").length;
    const peringatan = runs.filter((r) => r.status === "peringatan").length;
    const ditolak = runs.filter((r) => r.status === "ditolak").length;
    return { total: runs.length, diterima, peringatan, ditolak };
  }, [runs]);

  const perluTindakan = useMemo(
    () => runs.filter((r) => r.status === "ditolak" && !petaTindakan.has(r.id)),
    [runs, petaTindakan]
  );

  function ubah(id, patch) {
    setForm((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), ...patch } }));
  }

  async function kirim() {
    const daftar = tampil
      .filter((m) => String(form[m.id]?.nilai ?? "").trim() !== "")
      .map((m) => ({
        qc_material_id: m.id,
        nilai: form[m.id].nilai,
        catatan: form[m.id].catatan || "",
      }));
    if (!daftar.length) {
      toast.error("Belum ada nilai QC yang diisi.");
      return;
    }
    setSaving(true);
    try {
      const res = await simpan({ data: { tanggal, runs: daftar } });
      const dibuat = res.runs || [];
      const ditolak = dibuat.filter((r) => r.status === "ditolak");
      if (ditolak.length) {
        const r0 = ditolak[0];
        toast.error(`${ditolak.length} run ditolak — tindakan perbaikan wajib dibuat`);
        setAwalTindakan({
          sumber: "qc",
          sumber_id: r0.id,
          masalah: `QC ${petaTest.get(r0.test_kode)?.nama || r0.test_kode} level ${
            r0.level
          } ditolak (${(r0.aturan_dilanggar || []).map(labelAturan).join("; ")})`,
        });
        setTindakanOpen(true);
      } else {
        const peringatan = dibuat.filter((r) => r.status === "peringatan").length;
        toast.success(
          peringatan
            ? `${dibuat.length} run disimpan · ${peringatan} peringatan 1-2s`
            : `${dibuat.length} run diterima`
        );
      }
      setForm({});
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan QC");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Input QC Harian"
        description="Nilai kontrol semua level per alat; evaluasi Westgard dihitung otomatis"
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-[12px]">
              <Link to="/grafik-qc">
                <LineChart className="h-3.5 w-3.5" />
                Grafik L-J
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-[12px]">
              <Link to="/bahan-qc">
                <Plus className="h-3.5 w-3.5" />
                Bahan kontrol
              </Link>
            </Button>
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!boleh || saving}
              onClick={kirim}
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Simpan QC
            </Button>
          </>
        }
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Tanggal" className="w-[140px]">
          <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </Field>
        <Field label="Alat" className="w-[220px]">
          <Select value={alat} onChange={(e) => setAlat(e.target.value)}>
            <option value="">Semua alat</option>
            {daftarAlat.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </Select>
        </Field>
        <div className="ml-auto flex flex-wrap gap-2 pb-1 text-[11px]">
          <span className="rounded border border-border bg-white px-2 py-1">
            Run <span className="tnum font-bold">{ringkas.total}</span>
          </span>
          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700">
            Diterima <span className="tnum font-bold">{ringkas.diterima}</span>
          </span>
          <span className="rounded border border-yellow-300 bg-yellow-50 px-2 py-1 text-yellow-800">
            Peringatan <span className="tnum font-bold">{ringkas.peringatan}</span>
          </span>
          <span className="rounded border border-red-200 bg-red-50 px-2 py-1 text-red-700">
            Ditolak <span className="tnum font-bold">{ringkas.ditolak}</span>
          </span>
        </div>
      </div>

      {perluTindakan.length ? (
        <div className="mb-3 rounded border border-red-200 bg-red-50 p-2.5">
          <p className="flex items-center gap-1.5 text-[12px] font-bold text-red-800">
            <AlertTriangle className="h-3.5 w-3.5" />
            {perluTindakan.length} run ditolak belum memiliki tindakan perbaikan
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {perluTindakan.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setAwalTindakan({
                    sumber: "qc",
                    sumber_id: r.id,
                    masalah: `QC ${petaTest.get(r.test_kode)?.nama || r.test_kode} level ${
                      r.level
                    } ditolak (${(r.aturan_dilanggar || []).map(labelAturan).join("; ")})`,
                  });
                  setTindakanOpen(true);
                }}
                className="rounded border border-red-300 bg-white px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
              >
                {petaTest.get(r.test_kode)?.nama || r.test_kode} L{r.level} · buat tindakan
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {loading ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Memuat bahan kontrol…
        </p>
      ) : tampil.length ? (
        <div className="overflow-x-auto rounded border border-border bg-card">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-2 py-1.5 font-semibold">Pemeriksaan</th>
                <th className="px-2 py-1.5 font-semibold">Level</th>
                <th className="px-2 py-1.5 font-semibold">Lot</th>
                <th className="px-2 py-1.5 font-semibold">Mean ± SD</th>
                <th className="px-2 py-1.5 font-semibold">Nilai terukur</th>
                <th className="px-2 py-1.5 font-semibold">Status hari ini</th>
              </tr>
            </thead>
            <tbody>
              {tampil.map((m, idx) => {
                const test = petaTest.get(m.test_kode);
                const tampilTes =
                  idx === 0 || tampil[idx - 1].test_kode !== m.test_kode;
                return (
                  <BarisQc
                    key={m.id}
                    bahan={m}
                    test={test}
                    run={petaRun.get(m.id) || null}
                    nilai={form[m.id] || {}}
                    onChange={(patch) => ubah(m.id, patch)}
                    disabled={!boleh || saving}
                    tampilTes={tampilTes}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded border border-dashed border-border px-3 py-8 text-center text-[13px] text-muted-foreground">
          Belum ada bahan kontrol untuk alat ini.{" "}
          <Link to="/bahan-qc" className="font-semibold text-primary underline">
            Tambahkan bahan kontrol
          </Link>
          .
        </p>
      )}

      {!boleh ? (
        <p className="mt-2 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[12px] font-semibold text-yellow-800">
          Hanya analis dan petugas mutu yang dapat mengisi nilai QC.
        </p>
      ) : null}

      {runs.length ? (
        <div className="mt-3 overflow-x-auto rounded border border-border bg-card">
          <header className="border-b border-border px-3 py-2">
            <p className="text-[13px] font-bold">Riwayat run {formatTanggal(tanggal)}</p>
            <p className="text-[11px] text-muted-foreground">
              Setiap run menyimpan z-score, aturan yang dilanggar, dan pelakunya
            </p>
          </header>
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-2 py-1.5 font-semibold">Jam</th>
                <th className="px-2 py-1.5 font-semibold">Pemeriksaan</th>
                <th className="px-2 py-1.5 font-semibold">Level</th>
                <th className="px-2 py-1.5 text-right font-semibold">Nilai</th>
                <th className="px-2 py-1.5 text-right font-semibold">z</th>
                <th className="px-2 py-1.5 font-semibold">Status</th>
                <th className="px-2 py-1.5 font-semibold">Aturan</th>
                <th className="px-2 py-1.5 font-semibold">Petugas</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => {
                const meta = metaStatusQc(r.status);
                return (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="tnum px-2 py-1.5">{formatJam(r.waktu)}</td>
                    <td className="px-2 py-1.5 font-semibold">
                      {petaTest.get(r.test_kode)?.nama || r.test_kode}
                    </td>
                    <td className="px-2 py-1.5">L{r.level}</td>
                    <td className="tnum px-2 py-1.5 text-right font-bold">{r.nilai}</td>
                    <td className="tnum px-2 py-1.5 text-right">{r.zscore ?? "—"}</td>
                    <td className="px-2 py-1.5">
                      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    </td>
                    <td className="px-2 py-1.5 text-[11px] text-red-700">
                      {(r.aturan_dilanggar || []).map(labelAturan).join("; ") || "—"}
                    </td>
                    <td className="px-2 py-1.5 text-[11px] text-muted-foreground">
                      {r.petugas_email}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      <FormTindakan
        open={tindakanOpen}
        onOpenChange={setTindakanOpen}
        awal={awalTindakan}
        onSaved={muat}
        boleh={boleh}
      />
    </div>
  );
}