import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Save } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { FormTindakan } from "@/components/qc/FormTindakan";
import { useAuth } from "@/lib/AuthContext";
import { canInputQc } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggalWaktu } from "@/lib/format";
import { JENIS_KONTROL } from "@/lib/qc";
import { simpanQcKualitatifFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/kualitatif-qc")({
  component: KualitatifPage,
  head: () => ({ meta: [{ title: "QC Kualitatif · LIS Labkes Purwakarta" }] }),
});

const AWAL = {
  test_kode: "",
  jenis_kontrol: "positif",
  lot: "",
  hasil_harapan: "",
  hasil: "",
  catatan: "",
};

function KualitatifPage() {
  const { user } = useAuth();
  const boleh = canInputQc(user);
  const simpan = useServerFn(simpanQcKualitatifFn);

  const [tests, setTests] = useState([]);
  const [runs, setRuns] = useState([]);
  const [tindakan, setTindakan] = useState([]);
  const [form, setForm] = useState(AWAL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [awal, setAwal] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [t, r, ca] = await Promise.all([
        daftarAktif("Test", {}, { sort: "urutan", limit: 500 }),
        daftarAktif("QcQualitativeRun", {}, { sort: "-waktu", limit: 200 }),
        daftarAktif("CorrectiveAction", { sumber: "qc" }, { sort: "-created_date", limit: 300 }),
      ]);
      setTests(t);
      setRuns(r);
      setTindakan(ca);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const petaTest = useMemo(() => new Map(tests.map((t) => [t.kode, t])), [tests]);
  const petaTindakan = useMemo(() => {
    const m = new Map();
    tindakan.forEach((c) => {
      if (c.sumber_id) m.set(c.sumber_id, c);
    });
    return m;
  }, [tindakan]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function kirim() {
    if (!form.test_kode) {
      toast.error("Pemeriksaan wajib dipilih");
      return;
    }
    if (!form.hasil_harapan.trim() || !form.hasil.trim()) {
      toast.error("Hasil harapan dan hasil pemeriksaan wajib diisi");
      return;
    }
    setSaving(true);
    try {
      const res = await simpan({
        data: {
          test_kode: form.test_kode,
          jenis_kontrol: form.jenis_kontrol,
          lot: form.lot.trim(),
          hasil_harapan: form.hasil_harapan.trim(),
          hasil: form.hasil.trim(),
          catatan: form.catatan.trim(),
        },
      });
      if (res.sesuai) {
        toast.success("QC kualitatif sesuai harapan");
      } else {
        toast.error("Tidak sesuai harapan — tindakan perbaikan wajib dibuat");
        setAwal({
          sumber: "qc",
          sumber_id: res.id,
          masalah: `QC kualitatif ${
            petaTest.get(form.test_kode)?.nama || form.test_kode
          } tidak sesuai (harapan ${form.hasil_harapan.trim()}, hasil ${form.hasil.trim()})`,
        });
        setOpen(true);
      }
      setForm(AWAL);
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan QC kualitatif");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="QC Kualitatif"
        description="Urinalisis dan serologi (PM 8, PM 9) — ketidaksesuaian wajib tindakan perbaikan"
      />

      <div className="grid gap-3 lg:grid-cols-[380px_1fr]">
        <Panel title="Input run" description="Satu kontrol per run; kesesuaian dihitung otomatis">
          <div className="space-y-2.5">
            <Field label="Pemeriksaan" required>
              <Select value={form.test_kode} onChange={(e) => set("test_kode", e.target.value)}>
                <option value="">— Pilih pemeriksaan —</option>
                {tests.map((t) => (
                  <option key={t.kode} value={t.kode}>
                    {t.kode} · {t.nama}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Jenis kontrol" required>
                <Select
                  value={form.jenis_kontrol}
                  onChange={(e) => set("jenis_kontrol", e.target.value)}
                >
                  {JENIS_KONTROL.map((j) => (
                    <option key={j.value} value={j.value}>
                      {j.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Lot kontrol">
                <Input value={form.lot} onChange={(e) => set("lot", e.target.value)} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Hasil harapan" required>
                <Input
                  value={form.hasil_harapan}
                  maxLength={120}
                  onChange={(e) => set("hasil_harapan", e.target.value)}
                  placeholder="Positif / Negatif"
                />
              </Field>
              <Field label="Hasil terukur" required>
                <Input
                  value={form.hasil}
                  maxLength={120}
                  onChange={(e) => set("hasil", e.target.value)}
                  placeholder="Positif / Negatif"
                />
              </Field>
            </div>
            <Field label="Catatan">
              <Textarea
                rows={2}
                maxLength={300}
                value={form.catatan}
                onChange={(e) => set("catatan", e.target.value)}
              />
            </Field>
            <Button
              size="sm"
              className="w-full gap-1.5 text-[12px]"
              disabled={!boleh || saving}
              onClick={kirim}
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Simpan run
            </Button>
            {!boleh ? (
              <p className="rounded border border-yellow-300 bg-yellow-50 px-2.5 py-2 text-[11px] font-semibold text-yellow-800">
                Hanya analis dan petugas mutu yang dapat mengisi QC.
              </p>
            ) : null}
          </div>
        </Panel>

        <div className="overflow-x-auto rounded border border-border bg-card">
          <header className="border-b border-border px-3 py-2">
            <p className="text-[13px] font-bold">Riwayat QC kualitatif</p>
            <p className="text-[11px] text-muted-foreground">
              {runs.length} run · {runs.filter((r) => !r.sesuai).length} tidak sesuai
            </p>
          </header>
          {loading ? (
            <p className="px-3 py-6 text-[12px] text-muted-foreground">Memuat…</p>
          ) : runs.length ? (
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-2 py-1.5 font-semibold">Waktu</th>
                  <th className="px-2 py-1.5 font-semibold">Pemeriksaan</th>
                  <th className="px-2 py-1.5 font-semibold">Kontrol</th>
                  <th className="px-2 py-1.5 font-semibold">Harapan</th>
                  <th className="px-2 py-1.5 font-semibold">Hasil</th>
                  <th className="px-2 py-1.5 font-semibold">Sesuai</th>
                  <th className="px-2 py-1.5 font-semibold">Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => {
                  const ca = petaTindakan.get(r.id);
                  return (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <td className="tnum px-2 py-1.5 text-[11px]">
                        {formatTanggalWaktu(r.waktu)}
                      </td>
                      <td className="px-2 py-1.5 font-semibold">
                        {petaTest.get(r.test_kode)?.nama || r.test_kode}
                      </td>
                      <td className="px-2 py-1.5 text-[11px]">
                        {r.jenis_kontrol}
                        {r.lot ? ` · ${r.lot}` : ""}
                      </td>
                      <td className="px-2 py-1.5">{r.hasil_harapan}</td>
                      <td className="px-2 py-1.5">{r.hasil}</td>
                      <td className="px-2 py-1.5">
                        <StatusBadge tone={r.sesuai ? "green" : "red"}>
                          {r.sesuai ? "Sesuai" : "Tidak sesuai"}
                        </StatusBadge>
                      </td>
                      <td className="px-2 py-1.5">
                        {r.sesuai ? (
                          <span className="text-[11px] text-muted-foreground">—</span>
                        ) : ca ? (
                          <StatusBadge tone={ca.status === "selesai" ? "green" : "yellow"}>
                            {ca.status === "selesai" ? "Selesai" : "Terbuka"}
                          </StatusBadge>
                        ) : (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-700"
                            onClick={() => {
                              setAwal({
                                sumber: "qc",
                                sumber_id: r.id,
                                masalah: `QC kualitatif ${
                                  petaTest.get(r.test_kode)?.nama || r.test_kode
                                } tidak sesuai (harapan ${r.hasil_harapan}, hasil ${r.hasil})`,
                              });
                              setOpen(true);
                            }}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Buat tindakan
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="px-3 py-8 text-center text-[12px] text-muted-foreground">
              Belum ada run QC kualitatif.
            </p>
          )}
        </div>
      </div>

      <FormTindakan
        open={open}
        onOpenChange={setOpen}
        awal={awal}
        onSaved={muat}
        boleh={boleh}
      />
    </div>
  );
}