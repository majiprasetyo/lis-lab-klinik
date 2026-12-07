import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { AlertTriangle, Award, FileText, Loader2, Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { FormEqa } from "@/components/pme/FormEqa";
import { FormTindakan } from "@/components/qc/FormTindakan";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { canInputQc } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal, hariIniJakarta } from "@/lib/format";
import { metaKategoriEqa } from "@/lib/qc";

export const Route = createFileRoute("/_authed/pme")({
  component: PmePage,
  head: () => ({ meta: [{ title: "PME / Uji Profisiensi · LIS Labkes Purwakarta" }] }),
});

function PmePage() {
  const { user } = useAuth();
  const boleh = canInputQc(user);

  const [rows, setRows] = useState([]);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tahun, setTahun] = useState(() => hariIniJakarta().slice(0, 4));
  const [open, setOpen] = useState(false);
  const [tindakanOpen, setTindakanOpen] = useState(false);
  const [awalTindakan, setAwalTindakan] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [e, t] = await Promise.all([
        daftarAktif("EqaCycle", {}, { sort: "-tahun", limit: 500 }),
        daftarAktif("Test", {}, { limit: 500 }),
      ]);
      setRows(e);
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
    const set = new Set(rows.map((r) => String(r.tahun)));
    set.add(hariIniJakarta().slice(0, 4));
    return [...set].sort().reverse();
  }, [rows]);

  const tahunIni = useMemo(
    () => rows.filter((r) => String(r.tahun) === String(tahun)),
    [rows, tahun]
  );

  const ringkas = useMemo(() => {
    const total = tahunIni.length;
    const memuaskan = tahunIni.filter((r) => r.kategori === "memuaskan").length;
    const tidak = tahunIni.filter((r) => r.kategori === "tidak_memuaskan").length;
    return {
      total,
      memuaskan,
      tidak,
      persen: total ? Math.round((memuaskan / total) * 1000) / 10 : null,
    };
  }, [tahunIni]);

  const gagal = ringkas.persen !== null && ringkas.persen < 80;

  async function bukaBerkas(uri) {
    try {
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({
        file_uri: uri,
      });
      window.open(signed_url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Berkas tidak dapat dibuka");
    }
  }

  function buatTindakan() {
    const contoh = tahunIni.find((r) => r.kategori === "tidak_memuaskan") || tahunIni[0];
    setAwalTindakan({
      sumber: "pme",
      sumber_id: contoh?.id || "",
      masalah: contoh
        ? `PME ${contoh.penyelenggara} ${contoh.siklus} — ${
            petaTest.get(contoh.test_kode)?.nama || contoh.test_kode
          } tidak memuaskan (skor ${contoh.skor ?? "—"})`
        : `Cakupan parameter memuaskan PME tahun ${tahun} di bawah 80%`,
    });
    setTindakanOpen(true);
  }

  return (
    <div>
      <PageHeader
        title="PME / Uji Profisiensi"
        description="Rekap parameter per tahun; di bawah 80% memuaskan wajib tindakan perbaikan"
        actions={
          boleh ? (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              onClick={() => setOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah parameter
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
            Parameter <span className="tnum font-bold">{ringkas.total}</span>
          </span>
          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700">
            Memuaskan <span className="tnum font-bold">{ringkas.memuaskan}</span>
          </span>
          <span
            className={`rounded border px-2 py-1 font-bold ${
              gagal
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-border bg-white text-foreground"
            }`}
          >
            {ringkas.persen === null ? "—" : `${ringkas.persen}%`}
          </span>
        </div>
      </div>

      {gagal ? (
        <div className="mb-3 rounded border border-red-300 bg-red-50 p-2.5">
          <p className="flex items-center gap-1.5 text-[12px] font-bold text-red-800">
            <AlertTriangle className="h-3.5 w-3.5" />
            Cakupan parameter memuaskan {ringkas.persen}% — di bawah 80%, tindakan perbaikan wajib
            dibuat
          </p>
          {boleh ? (
            <Button
              size="sm"
              variant="outline"
              className="mt-1.5 h-7 border-red-300 bg-white text-[11px] text-red-700"
              onClick={buatTindakan}
            >
              Buat tindakan perbaikan
            </Button>
          ) : null}
        </div>
      ) : null}

      {loading ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Memuat data PME…
        </p>
      ) : tahunIni.length ? (
        <div className="overflow-x-auto rounded border border-border bg-card">
          <header className="border-b border-border px-3 py-2">
            <p className="flex items-center gap-1.5 text-[13px] font-bold">
              <Award className="h-3.5 w-3.5" />
              Parameter PME {tahun}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Skor z (atau persen) dan kategori dihitung dari nilai laboratorium vs target
            </p>
          </header>
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-2 py-1.5 font-semibold">Penyelenggara / siklus</th>
                <th className="px-2 py-1.5 font-semibold">Pemeriksaan</th>
                <th className="px-2 py-1.5 text-right font-semibold">Lab</th>
                <th className="px-2 py-1.5 text-right font-semibold">Target</th>
                <th className="px-2 py-1.5 text-right font-semibold">Skor</th>
                <th className="px-2 py-1.5 font-semibold">Kategori</th>
                <th className="px-2 py-1.5 font-semibold">Kirim</th>
                <th className="px-2 py-1.5 font-semibold">Berkas</th>
              </tr>
            </thead>
            <tbody>
              {tahunIni.map((r) => {
                const meta = metaKategoriEqa(r.kategori);
                return (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="px-2 py-1.5">
                      <p className="font-semibold">{r.penyelenggara}</p>
                      <p className="text-[11px] text-muted-foreground">{r.siklus}</p>
                    </td>
                    <td className="px-2 py-1.5">
                      <p>{petaTest.get(r.test_kode)?.nama || r.test_kode}</p>
                      {r.tindak_lanjut ? (
                        <p className="text-[10px] text-muted-foreground">{r.tindak_lanjut}</p>
                      ) : null}
                    </td>
                    <td className="tnum px-2 py-1.5 text-right">{r.nilai_lab ?? "—"}</td>
                    <td className="tnum px-2 py-1.5 text-right">
                      {r.nilai_target ?? "—"}
                      {r.sd_atau_batas ? (
                        <span className="block text-[10px] text-muted-foreground">
                          ± {r.sd_atau_batas}
                        </span>
                      ) : null}
                    </td>
                    <td className="tnum px-2 py-1.5 text-right font-bold">{r.skor ?? "—"}</td>
                    <td className="px-2 py-1.5">
                      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    </td>
                    <td className="px-2 py-1.5 text-[11px]">
                      {r.tanggal_kirim ? formatTanggal(r.tanggal_kirim) : "—"}
                      {r.batas_kirim ? (
                        <span className="block text-[10px] text-muted-foreground">
                          batas {formatTanggal(r.batas_kirim)}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-2 py-1.5">
                      {r.berkas_laporan ? (
                        <button
                          type="button"
                          onClick={() => bukaBerkas(r.berkas_laporan)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary underline"
                        >
                          <FileText className="h-3 w-3" />
                          Lihat
                        </button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded border border-dashed border-border px-3 py-8 text-center text-[13px] text-muted-foreground">
          Belum ada parameter PME untuk tahun {tahun}.
        </p>
      )}

      <FormEqa open={open} onOpenChange={setOpen} tests={tests} onSaved={muat} />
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