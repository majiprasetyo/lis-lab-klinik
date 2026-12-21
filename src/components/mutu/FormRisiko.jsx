import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { StatusBadge } from "@/components/common/StatusBadge";
import { simpanRisikoFn } from "@/lib/server-fns";
import { PROSES_RISIKO, STATUS_RISIKO, skorRisiko, tingkatDariSkor } from "@/lib/mutu";

const KOSONG = {
  proses: "pra_analitik",
  risiko: "",
  penyebab: "",
  dampak: 3,
  kemungkinan: 3,
  pengendalian_saat_ini: "",
  rencana_pengendalian: "",
  pemilik_risiko: "",
  tenggat: "",
  status: "terbuka",
  tanggal_review: "",
};

const TONE = { rendah: "green", sedang: "yellow", tinggi: "red", ekstrem: "red" };

export function FormRisiko({ open, onOpenChange, risiko, awal, onSaved }) {
  const simpan = useServerFn(simpanRisikoFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const dasar = risiko || awal || null;
    setForm(
      dasar
        ? {
            ...KOSONG,
            ...dasar,
            dampak: Number(dasar.dampak) || 3,
            kemungkinan: Number(dasar.kemungkinan) || 3,
            tenggat: dasar.tenggat || "",
            tanggal_review: dasar.tanggal_review || "",
          }
        : KOSONG
    );
  }, [open, risiko, awal]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  const skor = skorRisiko(form.dampak, form.kemungkinan);
  const tingkat = tingkatDariSkor(skor);

  async function kirim() {
    if (!form.risiko.trim()) {
      toast.error("Uraian risiko wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          id: risiko?.id,
          proses: form.proses,
          risiko: form.risiko.trim(),
          penyebab: form.penyebab.trim(),
          dampak: Number(form.dampak),
          kemungkinan: Number(form.kemungkinan),
          pengendalian_saat_ini: form.pengendalian_saat_ini.trim(),
          rencana_pengendalian: form.rencana_pengendalian.trim(),
          pemilik_risiko: form.pemilik_risiko.trim(),
          tenggat: form.tenggat || null,
          status: form.status,
          tanggal_review: form.tanggal_review || null,
        },
      });
      toast.success("Register risiko tersimpan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan risiko");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[500px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {risiko ? "Ubah risiko" : "Tambah risiko"}
          </SheetTitle>
          <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
            Skor <strong className="text-foreground">{skor}</strong>
            <StatusBadge tone={TONE[tingkat]}>{tingkat}</StatusBadge>
          </p>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <Field label="Proses" required>
            <Select value={form.proses} onChange={(e) => set("proses", e.target.value)}>
              {PROSES_RISIKO.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Risiko" required>
            <Textarea
              rows={2}
              maxLength={600}
              value={form.risiko}
              onChange={(e) => set("risiko", e.target.value)}
              placeholder="Contoh: spesimen tertukar antar pasien"
            />
          </Field>

          <Field label="Penyebab">
            <Textarea
              rows={2}
              maxLength={800}
              value={form.penyebab}
              onChange={(e) => set("penyebab", e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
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
            <Field label="Kemungkinan (1-5)" required>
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

          <Field label="Pengendalian saat ini">
            <Textarea
              rows={2}
              maxLength={800}
              value={form.pengendalian_saat_ini}
              onChange={(e) => set("pengendalian_saat_ini", e.target.value)}
            />
          </Field>

          <Field label="Rencana pengendalian">
            <Textarea
              rows={2}
              maxLength={800}
              value={form.rencana_pengendalian}
              onChange={(e) => set("rencana_pengendalian", e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Pemilik risiko">
              <Input
                maxLength={160}
                value={form.pemilik_risiko}
                onChange={(e) => set("pemilik_risiko", e.target.value)}
              />
            </Field>
            <Field label="Tenggat">
              <Input
                type="date"
                value={form.tenggat}
                onChange={(e) => set("tenggat", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Status" required>
              <Select value={form.status} onChange={(e) => set("status", e.target.value)}>
                {STATUS_RISIKO.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tanggal review">
              <Input
                type="date"
                value={form.tanggal_review}
                onChange={(e) => set("tanggal_review", e.target.value)}
              />
            </Field>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border p-3">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" onClick={kirim} disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Simpan
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}