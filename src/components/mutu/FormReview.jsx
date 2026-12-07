import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/common/Field";
import { BerkasField } from "@/components/staff/BerkasField";
import { ringkasanPeriodeFn, simpanReviewFn } from "@/lib/server-fns";
import { angka, hariIniJakarta } from "@/lib/format";
import { periodeHariIni } from "@/lib/mutu";

const KOSONG = {
  tanggal: "",
  periode: "",
  peserta: "",
  dipimpin_oleh: "",
  agenda: [],
  keputusan: "",
  rencana_tindak_lanjut: "",
  notulen: "",
  notulen_nama: "",
};

function agendaDariRingkasan(r) {
  const indikator = (r.indikator || []).filter((i) => i.nilai !== null && i.nilai !== undefined);
  const capai = indikator.filter((i) => i.capai).length;
  return [
    {
      topik: "Hasil indikator mutu",
      ringkasan: indikator.length
        ? `${capai} dari ${indikator.length} indikator mencapai target. ${indikator
            .map((i) => `${i.kode} ${angka(i.nilai, 2)}% (target ${angka(i.target, 2)}%)`)
            .join("; ")}`
        : "Belum ada nilai indikator pada periode ini.",
    },
    {
      topik: "QC internal (PMI)",
      ringkasan: `${r.qc.total} run QC: ${r.qc.diterima} diterima, ${r.qc.peringatan} peringatan, ${r.qc.ditolak} ditolak.`,
    },
    {
      topik: "PME",
      ringkasan: `${r.pme.total} siklus PME, ${r.pme.memuaskan} kategori memuaskan.`,
    },
    {
      topik: "Insiden keselamatan",
      ringkasan: `${r.insiden.total} laporan (${r.insiden.dilaporkan} dilaporkan, ${r.insiden.investigasi} investigasi, ${r.insiden.selesai} selesai); grading merah ${r.insiden.merah}.`,
    },
    {
      topik: "Keluhan pelanggan",
      ringkasan: `${r.keluhan.total} keluhan (${r.keluhan.baru} baru, ${r.keluhan.diproses} diproses, ${r.keluhan.selesai} selesai).`,
    },
    {
      topik: "Tindak lanjut rekomendasi sebelumnya",
      ringkasan: `${r.tindakan.terbuka} tindakan perbaikan masih terbuka.`,
    },
    { topik: "Laporan penanggung jawab", ringkasan: "" },
  ];
}

export function FormReview({ open, onOpenChange, review, onSaved }) {
  const simpan = useServerFn(simpanReviewFn);
  const ringkas = useServerFn(ringkasanPeriodeFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);
  const [memuat, setMemuat] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      review
        ? {
            ...KOSONG,
            ...review,
            tanggal: review.tanggal || "",
            agenda: Array.isArray(review.agenda) ? review.agenda : [],
          }
        : { ...KOSONG, tanggal: hariIniJakarta(), periode: periodeHariIni() }
    );
  }, [open, review]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function setAgenda(i, k, v) {
    setForm((f) => ({
      ...f,
      agenda: f.agenda.map((a, idx) => (idx === i ? { ...a, [k]: v } : a)),
    }));
  }

  async function susunRingkasan() {
    if (!form.periode) {
      toast.error("Isi periode data terlebih dahulu");
      return;
    }
    setMemuat(true);
    try {
      const r = await ringkas({ data: { periode: form.periode } });
      set("agenda", agendaDariRingkasan(r));
      toast.success("Ringkasan periode dimuat ke agenda");
    } catch (err) {
      toast.error(err?.message || "Gagal memuat ringkasan periode");
    } finally {
      setMemuat(false);
    }
  }

  async function kirim() {
    if (!form.tanggal || !form.periode) {
      toast.error("Tanggal rapat dan periode data wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          id: review?.id,
          tanggal: form.tanggal,
          periode: form.periode,
          peserta: form.peserta.trim(),
          dipimpin_oleh: form.dipimpin_oleh.trim(),
          agenda: form.agenda.map((a) => ({
            topik: String(a.topik || "").trim(),
            ringkasan: String(a.ringkasan || "").trim(),
          })),
          keputusan: form.keputusan.trim(),
          rencana_tindak_lanjut: form.rencana_tindak_lanjut.trim(),
          notulen: form.notulen || "",
          notulen_nama: form.notulen_nama || "",
        },
      });
      toast.success("Tinjauan manajemen tersimpan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan tinjauan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[620px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {review ? "Ubah tinjauan manajemen" : "Tinjauan manajemen baru"}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tanggal rapat" required>
              <Input
                type="date"
                value={form.tanggal}
                onChange={(e) => set("tanggal", e.target.value)}
              />
            </Field>
            <Field label="Periode data" required>
              <Input
                type="month"
                value={form.periode}
                onChange={(e) => set("periode", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Dipimpin oleh">
              <Input
                maxLength={160}
                value={form.dipimpin_oleh}
                onChange={(e) => set("dipimpin_oleh", e.target.value)}
              />
            </Field>
            <Field label="Peserta">
              <Input
                maxLength={600}
                value={form.peserta}
                onChange={(e) => set("peserta", e.target.value)}
                placeholder="Nama peserta dipisah koma"
              />
            </Field>
          </div>

          <div className="rounded border border-border bg-muted/30 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-foreground">
                Agenda & ringkasan data periode
              </p>
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1.5 text-[11px]"
                disabled={memuat}
                onClick={susunRingkasan}
              >
                {memuat ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                Muat ringkasan periode
              </Button>
            </div>
            <p className="mt-1 text-[10px] leading-snug text-muted-foreground">
              Ringkasan indikator, PMI, PME, insiden, keluhan, dan tindakan perbaikan terbuka
              disusun otomatis dari data aplikasi.
            </p>
          </div>

          <div className="space-y-2">
            {form.agenda.map((a, i) => (
              <div key={i} className="rounded border border-border p-2">
                <div className="flex items-center gap-2">
                  <Input
                    className="h-8"
                    maxLength={200}
                    value={a.topik || ""}
                    onChange={(e) => setAgenda(i, "topik", e.target.value)}
                    placeholder="Topik agenda"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      set(
                        "agenda",
                        form.agenda.filter((_, idx) => idx !== i)
                      )
                    }
                    className="shrink-0 text-muted-foreground hover:text-red-600"
                    aria-label="Hapus agenda"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <Textarea
                  className="mt-1.5"
                  rows={2}
                  maxLength={2000}
                  value={a.ringkasan || ""}
                  onChange={(e) => setAgenda(i, "ringkasan", e.target.value)}
                  placeholder="Pembahasan / ringkasan"
                />
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 text-[11px]"
              onClick={() => set("agenda", [...form.agenda, { topik: "", ringkasan: "" }])}
            >
              <Plus className="h-3 w-3" />
              Tambah agenda
            </Button>
          </div>

          <Field label="Keputusan rapat">
            <Textarea
              rows={3}
              maxLength={3000}
              value={form.keputusan}
              onChange={(e) => set("keputusan", e.target.value)}
            />
          </Field>

          <Field label="Rencana tindak lanjut">
            <Textarea
              rows={3}
              maxLength={3000}
              value={form.rencana_tindak_lanjut}
              onChange={(e) => set("rencana_tindak_lanjut", e.target.value)}
            />
          </Field>

          <BerkasField
            label="Notulen rapat"
            value={form.notulen}
            nama={form.notulen_nama}
            accept="application/pdf,image/*"
            onChange={({ berkas, nama }) => {
              set("notulen", berkas);
              set("notulen_nama", nama);
            }}
          />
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