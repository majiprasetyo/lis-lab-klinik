import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeftRight, Loader2, Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { FormBanding } from "@/components/banding/FormBanding";
import { GrafikSebar } from "@/components/banding/GrafikSebar";
import { useAuth } from "@/lib/AuthContext";
import { canInputQc } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal, hariIniJakarta } from "@/lib/format";

export const Route = createFileRoute("/_authed/uji-banding")({
  component: BandingPage,
  head: () => ({ meta: [{ title: "Uji Banding Alat · LIS Labkes Purwakarta" }] }),
});

function BandingPage() {
  const { user } = useAuth();
  const boleh = canInputQc(user);

  const [rows, setRows] = useState([]);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tahun, setTahun] = useState(() => hariIniJakarta().slice(0, 4));
  const [open, setOpen] = useState(false);
  const [pilih, setPilih] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [c, t] = await Promise.all([
        daftarAktif("ComparisonStudy", {}, { sort: "-tanggal", limit: 500 }),
        daftarAktif("Test", {}, { limit: 500 }),
      ]);
      setRows(c);
      setTests(t);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const petaTest = useMemo(() => new Map(tests.map((t) => [t.kode, t])), [tests]);

  const daftarTahun = useMemo(() => {
    const set = new Set(rows.map((r) => String(r.tanggal || "").slice(0, 4)).filter(Boolean));
    set.add(hariIniJakarta().slice(0, 4));
    return [...set].sort().reverse();
  }, [rows]);

  const tahunIni = useMemo(
    () => rows.filter((r) => String(r.tanggal || "").slice(0, 4) === String(tahun)),
    [rows, tahun]
  );

  /** Pengingat: tes numerik yang belum diuji banding dua kali tahun ini. */
  const belumDua = useMemo(() => {
    const hitung = new Map();
    tahunIni.forEach((r) => hitung.set(r.test_kode, (hitung.get(r.test_kode) || 0) + 1));
    return tests
      .filter((t) => t.tipe_hasil !== "kualitatif")
      .map((t) => ({ ...t, jumlah: hitung.get(t.kode) || 0 }))
      .filter((t) => t.jumlah < 2)
      .sort((a, b) => a.jumlah - b.jumlah);
  }, [tests, tahunIni]);

  const lulus = tahunIni.filter((r) => r.kesimpulan === "lulus").length;

  return (
    <div>
      <PageHeader
        title="Uji Banding Alat"
        description="PM 1.2 — kesesuaian dua alat/metode: bias %, korelasi r, dan grafik sebar"
        actions={
          boleh ? (
            <Button size="sm" className="h-8 gap-1.5 text-[12px]" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Tambah uji banding
            </Button>
          ) : null
        }
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Tahun" className="w-[120px]">
          <Select value={tahun} onChange={(e) => setTahun(e.target.value)}>
            {daftarTahun.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
        </Field>
        <div className="ml-auto flex flex-wrap gap-2 pb-1 text-[11px]">
          <span className="rounded border border-border bg-white px-2 py-1">
            Uji banding <span className="tnum font-bold">{tahunIni.length}</span>
          </span>
          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700">
            Lulus <span className="tnum font-bold">{lulus}</span>
          </span>
          <span className="rounded border border-border bg-white px-2 py-1">
            Belum 2× <span className="tnum font-bold">{belumDua.length}</span>
          </span>
        </div>
      </div>

      {belumDua.length ? (
        <div className="mb-3 rounded border border-yellow-300 bg-yellow-50 p-2.5">
          <p className="flex items-center gap-1.5 text-[12px] font-bold text-yellow-800">
            <AlertTriangle className="h-3.5 w-3.5" />
            {belumDua.length} pemeriksaan belum diuji banding dua kali pada tahun {tahun}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-yellow-800">
            {belumDua
              .slice(0, 12)
              .map((t) => `${t.nama} (${t.jumlah}×)`)
              .join(" · ")}
            {belumDua.length > 12 ? ` · +${belumDua.length - 12} lainnya` : ""}
          </p>
        </div>
      ) : null}

      {loading ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Memuat uji banding…
        </p>
      ) : tahunIni.length ? (
        <div className="space-y-3">
          <div className="overflow-x-auto rounded border border-border bg-card">
            <header className="border-b border-border px-3 py-2">
              <p className="flex items-center gap-1.5 text-[13px] font-bold">
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Uji banding {tahun}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Lulus bila |bias| ≤ batas terima dan r ≥ 0,975 — klik baris untuk melihat grafik
              </p>
            </header>
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-2 py-1.5 font-semibold">Tanggal</th>
                  <th className="px-2 py-1.5 font-semibold">Pemeriksaan</th>
                  <th className="px-2 py-1.5 font-semibold">Alat A → B</th>
                  <th className="px-2 py-1.5 text-right font-semibold">n</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Bias %</th>
                  <th className="px-2 py-1.5 text-right font-semibold">r</th>
                  <th className="px-2 py-1.5 font-semibold">Kesimpulan</th>
                </tr>
              </thead>
              <tbody>
                {tahunIni.map((r) => (
                  <tr
                    key={r.id}
                    className={`cursor-pointer border-b border-border last:border-0 hover:bg-accent/40 ${
                      pilih?.id === r.id ? "bg-accent/60" : ""
                    }`}
                    onClick={() => setPilih(r)}
                  >
                    <td className="tnum px-2 py-1.5">{formatTanggal(r.tanggal)}</td>
                    <td className="px-2 py-1.5 font-semibold">
                      {petaTest.get(r.test_kode)?.nama || r.test_kode}
                    </td>
                    <td className="px-2 py-1.5 text-[11px]">
                      {r.alat_a} → {r.alat_b}
                    </td>
                    <td className="tnum px-2 py-1.5 text-right">{r.jumlah_sampel ?? "—"}</td>
                    <td className="tnum px-2 py-1.5 text-right">{r.bias_persen ?? "—"}</td>
                    <td className="tnum px-2 py-1.5 text-right">
                      {r.koefisien_korelasi_r ?? "—"}
                    </td>
                    <td className="px-2 py-1.5">
                      <StatusBadge tone={r.kesimpulan === "lulus" ? "green" : "red"}>
                        {r.kesimpulan === "lulus" ? "Lulus" : "Tidak lulus"}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pilih ? (
            <div className="rounded border border-border bg-card">
              <header className="border-b border-border px-3 py-2">
                <p className="text-[13px] font-bold">
                  Grafik sebar — {petaTest.get(pilih.test_kode)?.nama || pilih.test_kode}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {pilih.alat_a} (sumbu X) vs {pilih.alat_b} (sumbu Y) · garis putus-putus =
                  kesetaraan sempurna
                </p>
              </header>
              <div className="bg-white p-2">
                <GrafikSebar pasangan={pilih.pasangan_data || []} tinggi={300} />
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="rounded border border-dashed border-border px-3 py-8 text-center text-[13px] text-muted-foreground">
          Belum ada uji banding pada tahun {tahun}.
        </p>
      )}

      <FormBanding
        open={open}
        onOpenChange={setOpen}
        tests={tests.filter((t) => t.tipe_hasil !== "kualitatif")}
        onSaved={muat}
      />
    </div>
  );
}