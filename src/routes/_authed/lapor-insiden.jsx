import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { simpanInsidenFn } from "@/lib/server-fns";
import { JENIS_INSIDEN, skorRisiko, tingkatDariSkor } from "@/lib/mutu";
import { hariIniJakarta } from "@/lib/format";
import { useAuth } from "@/lib/AuthContext";
import { canLihatInsiden } from "@/lib/roles";

export const Route = createFileRoute("/_authed/lapor-insiden")({
  component: LaporInsidenPage,
  head: () => ({ meta: [{ title: "Lapor Insiden · LIS Labkes Purwakarta" }] }),
});

const KOSONG = {
  jenis: "knc",
  tanggal_kejadian: "",
  lokasi: "",
  kronologi: "",
  tindakan_segera: "",
  akibat: "",
  dampak: 3,
  kemungkinan: 3,
  anonim: false,
};

const TONE = { rendah: "green", sedang: "yellow", tinggi: "red", ekstrem: "red" };

function LaporInsidenPage() {
  const { user } = useAuth();
  const simpan = useServerFn(simpanInsidenFn);
  const [form, setForm] = useState({ ...KOSONG, tanggal_kejadian: hariIniJakarta() });
  const [saving, setSaving] = useState(false);
  const [terkirim, setTerkirim] = useState(null);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  const skor = skorRisiko(form.dampak, form.kemungkinan);
  const tingkat = tingkatDariSkor(skor);

  async function kirim() {
    if (!form.lokasi.trim() || !form.kronologi.trim()) {
      toast.error("Lokasi dan kronologi kejadian wajib diisi");
      return;
    }
    setSaving(true);
    try {
      const res = await simpan({
        data: {
          jenis: form.jenis,
          tanggal_kejadian: form.tanggal_kejadian || hariIniJakarta(),
          lokasi: form.lokasi.trim(),
          kronologi: form.kronologi.trim(),
          tindakan_segera: form.tindakan_segera.trim(),
          akibat: form.akibat.trim(),
          dampak: Number(form.dampak),
          kemungkinan: Number(form.kemungkinan),
          anonim: !!form.anonim,
        },
      });
      setTerkirim(res);
      setForm({ ...KOSONG, tanggal_kejadian: hariIniJakarta() });
      toast.success("Laporan insiden terkirim");
    } catch (err) {
      toast.error(err?.message || "Gagal mengirim laporan insiden");
    } finally {
      setSaving(false);
    }
  }

  if (terkirim) {
    return (
      <div className="space-y-4">
        <PageHeader title="Laporan terkirim" />
        <Panel title="Terima kasih" description="Laporan diteruskan ke petugas mutu">
          <div className="flex items-start gap-2 rounded border border-emerald-200 bg-emerald-50 p-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <div className="text-[12px] leading-snug text-emerald-800">
              <p className="font-semibold">Laporan insiden berhasil dicatat.</p>
              <p className="mt-0.5">
                {terkirim.anonim
                  ? "Laporan dikirim secara anonim — identitas Anda tidak disimpan."
                  : "Identitas Anda tercatat sebagai pelapor."}
              </p>
              <p className="mt-0.5">
                Petugas mutu akan menelaah laporan ini. Pelaporan tidak digunakan untuk menyalahkan
                individu (no blame culture).
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setTerkirim(null)}>
              Laporkan insiden lain
            </Button>
            {canLihatInsiden(user) ? (
              <Button size="sm" variant="outline" asChild>
                <Link to="/insiden">Buka daftar insiden</Link>
              </Button>
            ) : null}
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Lapor Insiden"
        description="Semua staf dapat melaporkan insiden keselamatan pasien, termasuk secara anonim"
      />

      <Panel
        title="Formulir laporan insiden"
        description="Isi data kejadian sejujur mungkin — laporan dipakai untuk perbaikan sistem"
        actions={
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldAlert className="h-3.5 w-3.5" />
            Skor {skor}
            <StatusBadge tone={TONE[tingkat]}>{tingkat}</StatusBadge>
          </span>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Jenis insiden" required>
              <Select value={form.jenis} onChange={(e) => set("jenis", e.target.value)}>
                {JENIS_INSIDEN.map((j) => (
                  <option key={j.value} value={j.value}>
                    {j.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tanggal kejadian" required>
              <Input
                type="date"
                value={form.tanggal_kejadian}
                onChange={(e) => set("tanggal_kejadian", e.target.value)}
              />
            </Field>
            <Field label="Lokasi kejadian" required>
              <Input
                maxLength={200}
                value={form.lokasi}
                onChange={(e) => set("lokasi", e.target.value)}
                placeholder="Contoh: ruang sampling"
              />
            </Field>
          </div>

          <Field label="Kronologi kejadian" required>
            <QuickTextTextarea
              kunci="insiden.kronologi"
              rows={4}
              maxLength={2000}
              value={form.kronologi}
              onChange={(v) => set("kronologi", v)}
              placeholder="Uraikan urutan kejadian, siapa dan apa yang terlibat"
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tindakan segera">
              <QuickTextTextarea
                kunci="insiden.tindakan_segera"
                rows={2}
                maxLength={1000}
                value={form.tindakan_segera}
                onChange={(v) => set("tindakan_segera", v)}
              />
            </Field>
            <Field label="Akibat / dampak">
              <Textarea
                rows={2}
                maxLength={1000}
                value={form.akibat}
                onChange={(e) => set("akibat", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Dampak (1-5)" required>
              <Select
                value={form.dampak}
                onChange={(e) => set("dampak", Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Kemungkinan terulang (1-5)" required>
              <Select
                value={form.kemungkinan}
                onChange={(e) => set("kemungkinan", Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <label className="flex items-start gap-2 rounded border border-border bg-muted/30 p-2.5">
            <input
              type="checkbox"
              className="mt-0.5 h-3.5 w-3.5"
              checked={form.anonim}
              onChange={(e) => set("anonim", e.target.checked)}
            />
            <span className="text-[11px] leading-snug text-foreground">
              <strong>Laporkan secara anonim.</strong> Identitas Anda tidak disimpan pada laporan
              maupun log audit.
            </span>
          </label>

          <div className="flex justify-end">
            <Button size="sm" className="gap-1.5" onClick={kirim} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Kirim laporan
            </Button>
          </div>
        </div>
      </Panel>
    </div>
  );
}