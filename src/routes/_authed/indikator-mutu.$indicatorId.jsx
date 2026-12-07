import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { FormNilai } from "@/components/mutu/FormNilai";
import { GrafikTren } from "@/components/mutu/GrafikTren";
import { simpanIndikatorFn } from "@/lib/server-fns";
import { daftarAktif } from "@/lib/lab-api";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster } from "@/lib/roles";
import {
  ARAH_INDIKATOR,
  FREKUENSI_INDIKATOR,
  JENIS_INDIKATOR,
  SUMBER_INDIKATOR,
  capaiTarget,
  labelPeriode,
  periodeHariIni,
  periodeTahun,
} from "@/lib/mutu";
import { angka, formatTanggalWaktu } from "@/lib/format";

export const Route = createFileRoute("/_authed/indikator-mutu/$indicatorId")({
  component: IndikatorPage,
  head: () => ({ meta: [{ title: "Indikator Mutu · LIS Labkes Purwakarta" }] }),
});

function IndikatorPage() {
  const { indicatorId } = Route.useParams();
  const { user } = useAuth();
  const boleh = canManageMaster(user);
  const simpanIndikator = useServerFn(simpanIndikatorFn);

  const [ind, setInd] = useState(null);
  const [nilai, setNilai] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bukaNilai, setBukaNilai] = useState(false);
  const [form, setForm] = useState(null);

  const tahun = periodeHariIni().slice(0, 4);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [rows, values] = await Promise.all([
        daftarAktif("QualityIndicator", { id: indicatorId }, { limit: 1 }),
        daftarAktif("IndicatorValue", { indicator_id: indicatorId }, { sort: "periode", limit: 300 }),
      ]);
      const r = rows[0] || null;
      setInd(r);
      setNilai(values);
      setForm(r ? { ...r } : null);
    } catch (err) {
      toast.error(err?.message || "Gagal memuat indikator");
    } finally {
      setLoading(false);
    }
  }, [indicatorId]);

  useEffect(() => {
    muat();
  }, [muat]);

  const periode = useMemo(() => periodeTahun(tahun), [tahun]);
  const nilaiTahun = useMemo(
    () => nilai.filter((v) => String(v.periode).startsWith(tahun)),
    [nilai, tahun]
  );

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function simpanTarget() {
    setSaving(true);
    try {
      await simpanIndikator({
        data: {
          id: ind.id,
          kode: form.kode,
          nama: form.nama,
          jenis: form.jenis,
          definisi: form.definisi || "",
          numerator: form.numerator || "",
          denominator: form.denominator || "",
          target: Number(form.target),
          arah: form.arah,
          sumber_otomatis: form.sumber_otomatis,
          frekuensi: form.frekuensi,
          aktif: form.aktif !== false,
        },
      });
      toast.success("Indikator diperbarui");
      muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan indikator");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="p-6 text-center text-[12px] text-muted-foreground">Memuat indikator…</p>;
  }

  if (!ind || !form) {
    return (
      <div className="space-y-3">
        <PageHeader title="Indikator tidak ditemukan" />
        <Link to="/dasbor-mutu" className="text-[12px] font-semibold text-primary hover:underline">
          Kembali ke dasbor mutu
        </Link>
      </div>
    );
  }

  const terakhir = nilaiTahun.length ? nilaiTahun[nilaiTahun.length - 1] : null;
  const capai = capaiTarget(terakhir?.nilai, ind.target, ind.arah);

  return (
    <div className="space-y-4">
      <Link
        to="/dasbor-mutu"
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        Dasbor mutu
      </Link>

      <PageHeader
        title={ind.nama}
        description={`${ind.kode} · ${labelPeriode(tahun)} · target ${
          ind.arah === "rendah_baik" ? "≤" : "≥"
        } ${angka(ind.target, 2)}%`}
        actions={
          <Button
            size="sm"
            className="h-8 gap-1.5 text-[12px]"
            disabled={!boleh}
            onClick={() => setBukaNilai(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            Isi / hitung nilai
          </Button>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Tren capaian" description={`Januari – Desember ${tahun}`}>
          <GrafikTren indikator={ind} periode={periode} nilai={nilaiTahun} />
          <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
            <span>Nilai terakhir: {terakhir ? `${angka(terakhir.nilai, 2)}%` : "—"}</span>
            {capai === null ? null : (
              <StatusBadge tone={capai ? "green" : "red"}>
                {capai ? "Mencapai target" : "Di bawah target"}
              </StatusBadge>
            )}
          </div>
        </Panel>

        <Panel title="Pengaturan indikator" description="Target dapat diubah oleh petugas mutu">
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Target (%)" required>
                <Input
                  type="number"
                  step="0.01"
                  value={form.target ?? ""}
                  disabled={!boleh}
                  onChange={(e) => set("target", e.target.value)}
                />
              </Field>
              <Field label="Arah">
                <Select
                  value={form.arah}
                  disabled={!boleh}
                  onChange={(e) => set("arah", e.target.value)}
                >
                  {ARAH_INDIKATOR.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Jenis">
                <Select
                  value={form.jenis}
                  disabled={!boleh}
                  onChange={(e) => set("jenis", e.target.value)}
                >
                  {JENIS_INDIKATOR.map((j) => (
                    <option key={j.value} value={j.value}>
                      {j.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Frekuensi">
                <Select
                  value={form.frekuensi}
                  disabled={!boleh}
                  onChange={(e) => set("frekuensi", e.target.value)}
                >
                  {FREKUENSI_INDIKATOR.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Sumber data">
              <Select
                value={form.sumber_otomatis}
                disabled={!boleh}
                onChange={(e) => set("sumber_otomatis", e.target.value)}
              >
                {SUMBER_INDIKATOR.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Definisi operasional">
              <Textarea
                rows={2}
                maxLength={800}
                value={form.definisi || ""}
                disabled={!boleh}
                onChange={(e) => set("definisi", e.target.value)}
              />
            </Field>
            {boleh ? (
              <Button size="sm" className="w-full gap-1.5" disabled={saving} onClick={simpanTarget}>
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Simpan pengaturan
              </Button>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Hanya admin dan petugas mutu yang dapat mengubah target indikator.
              </p>
            )}
          </div>
        </Panel>
      </div>

      <Panel title="Nilai per periode" description={`${nilai.length} periode tercatat`}>
        {!nilai.length ? (
          <p className="py-6 text-center text-[12px] text-muted-foreground">
            Belum ada nilai indikator.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="py-1.5 pr-2">Periode</th>
                  <th className="py-1.5 pr-2">N / D</th>
                  <th className="py-1.5 pr-2">Nilai</th>
                  <th className="py-1.5 pr-2">Capaian</th>
                  <th className="py-1.5 pr-2">Analisis</th>
                  <th className="py-1.5">Diisi</th>
                </tr>
              </thead>
              <tbody>
                {[...nilai].reverse().map((v) => {
                  const ok = capaiTarget(v.nilai, ind.target, ind.arah);
                  return (
                    <tr key={v.id} className="border-b border-border/60 align-top">
                      <td className="py-1.5 pr-2 font-semibold">{v.periode}</td>
                      <td className="tnum py-1.5 pr-2 text-muted-foreground">
                        {v.numerator ?? "—"} / {v.denominator ?? "—"}
                      </td>
                      <td className="tnum py-1.5 pr-2 font-semibold">{angka(v.nilai, 2)}%</td>
                      <td className="py-1.5 pr-2">
                        <StatusBadge tone={ok ? "green" : "red"}>
                          {ok ? "Tercapai" : "Tidak"}
                        </StatusBadge>
                      </td>
                      <td className="max-w-[280px] py-1.5 pr-2">
                        <p className="line-clamp-2 text-[11px] text-muted-foreground">
                          {v.analisis || "—"}
                        </p>
                      </td>
                      <td className="py-1.5 text-[11px] text-muted-foreground">
                        {v.diisi_oleh_email || "—"}
                        <br />
                        {formatTanggalWaktu(v.waktu_isi)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <FormNilai
        open={bukaNilai}
        onOpenChange={setBukaNilai}
        indikator={ind}
        periodeAwal={periodeHariIni()}
        onSaved={muat}
      />
    </div>
  );
}