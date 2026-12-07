import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { BerkasField } from "@/components/staff/BerkasField";
import { simpanInstrumentLogFn } from "@/lib/server-fns";
import { JENIS_LOG } from "@/lib/alat";
import { hariIniJakarta } from "@/lib/format";

const KOSONG = {
  jenis: "uji_fungsi_harian",
  tanggal: "",
  uraian: "",
  hasil: "baik",
  pihak_luar: "",
  pihak_luar_kontak: "",
  sertifikat: "",
  sertifikat_nama: "",
  jadwal_berikutnya: "",
};

export function InstrumentLogSheet({ open, onOpenChange, alat, log, onSaved }) {
  const simpan = useServerFn(simpanInstrumentLogFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      log
        ? {
            ...KOSONG,
            ...log,
            tanggal: log.tanggal || "",
            jadwal_berikutnya: log.jadwal_berikutnya || "",
          }
        : { ...KOSONG, tanggal: hariIniJakarta() }
    );
  }, [open, log]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function kirim() {
    if (!form.uraian.trim() && form.jenis !== "uji_fungsi_harian") {
      toast.error("Uraian kegiatan wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          id: log?.id,
          instrument_id: alat.id,
          jenis: form.jenis,
          tanggal: form.tanggal || hariIniJakarta(),
          uraian: form.uraian,
          hasil: form.hasil,
          pihak_luar: form.pihak_luar,
          pihak_luar_kontak: form.pihak_luar_kontak,
          sertifikat: form.sertifikat,
          sertifikat_nama: form.sertifikat_nama,
          jadwal_berikutnya: form.jadwal_berikutnya || null,
        },
      });
      toast.success("Riwayat alat tersimpan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan riwayat alat");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[420px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {log ? "Ubah riwayat" : "Catat riwayat alat"}
          </SheetTitle>
          <p className="text-[11px] text-muted-foreground">{alat?.nama_alat}</p>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <Field label="Jenis kegiatan" required>
            <Select value={form.jenis} onChange={(e) => set("jenis", e.target.value)}>
              {JENIS_LOG.map((j) => (
                <option key={j.value} value={j.value}>
                  {j.label}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Tanggal" required>
              <Input
                type="date"
                value={form.tanggal}
                onChange={(e) => set("tanggal", e.target.value)}
              />
            </Field>
            <Field label="Hasil">
              <Select value={form.hasil} onChange={(e) => set("hasil", e.target.value)}>
                <option value="baik">Baik</option>
                <option value="tidak_baik">Tidak baik</option>
              </Select>
            </Field>
          </div>

          <Field label="Uraian kegiatan" required={form.jenis !== "uji_fungsi_harian"}>
            <Textarea
              rows={3}
              maxLength={600}
              value={form.uraian}
              placeholder="Pemeriksaan yang dilakukan, temuan, tindakan…"
              onChange={(e) => set("uraian", e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Pihak luar (nama)" hint="Bila dikerjakan teknisi/vendor.">
              <Input value={form.pihak_luar} onChange={(e) => set("pihak_luar", e.target.value)} />
            </Field>
            <Field label="Kontak pihak luar">
              <Input
                value={form.pihak_luar_kontak}
                onChange={(e) => set("pihak_luar_kontak", e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Jadwal berikutnya"
            hint="Dipakai untuk pengingat kalibrasi/pemeliharaan di Beranda."
          >
            <Input
              type="date"
              value={form.jadwal_berikutnya}
              onChange={(e) => set("jadwal_berikutnya", e.target.value)}
            />
          </Field>

          <BerkasField
            label="Sertifikat / bukti"
            value={form.sertifikat}
            nama={form.sertifikat_nama}
            hint="Disimpan privat di dalam aplikasi."
            onChange={({ berkas, nama }) =>
              setForm((f) => ({ ...f, sertifikat: berkas, sertifikat_nama: nama }))
            }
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