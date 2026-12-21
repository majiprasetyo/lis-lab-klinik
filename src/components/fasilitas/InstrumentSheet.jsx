import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/common/Field";
import { BerkasField } from "@/components/staff/BerkasField";
import { KonfirmasiHapus } from "@/components/common/KonfirmasiHapus";
import { simpanData, simpanInstrumentFn } from "@/lib/server-fns";
import { STATUS_ALAT } from "@/lib/alat";

const KOSONG = {
  nama_alat: "",
  merek: "",
  tipe: "",
  no_seri: "",
  perusahaan_vendor: "",
  kontak_vendor_teknisi: "",
  lokasi: "",
  bagian: "",
  tgl_diterima: "",
  tgl_mulai_pakai: "",
  tgl_berhenti: "",
  status: "aktif",
  penanggung_jawab_email: "",
  foto: "",
  foto_nama: "",
};

export function InstrumentSheet({ open, onOpenChange, alat, onSaved }) {
  const simpan = useServerFn(simpanInstrumentFn);
  const simpanUmum = useServerFn(simpanData);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      alat
        ? {
            ...KOSONG,
            ...alat,
            tgl_diterima: alat.tgl_diterima || "",
            tgl_mulai_pakai: alat.tgl_mulai_pakai || "",
            tgl_berhenti: alat.tgl_berhenti || "",
          }
        : KOSONG
    );
  }, [open, alat]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function kirim() {
    if (!form.nama_alat.trim()) {
      toast.error("Nama alat wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          id: alat?.id,
          nama_alat: form.nama_alat.trim(),
          merek: form.merek,
          tipe: form.tipe,
          no_seri: form.no_seri,
          perusahaan_vendor: form.perusahaan_vendor,
          kontak_vendor_teknisi: form.kontak_vendor_teknisi,
          lokasi: form.lokasi,
          bagian: form.bagian,
          tgl_diterima: form.tgl_diterima || null,
          tgl_mulai_pakai: form.tgl_mulai_pakai || null,
          tgl_berhenti: form.tgl_berhenti || null,
          status: form.status,
          penanggung_jawab_email: form.penanggung_jawab_email,
          foto: form.foto,
          foto_nama: form.foto_nama,
        },
      });
      toast.success(alat ? "Data alat diperbarui" : "Alat ditambahkan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan alat");
    } finally {
      setSaving(false);
    }
  }

  async function hapus() {
    try {
      await simpanUmum({ data: { tabel: "Instrument", aksi: "delete", id: alat.id } });
      toast.success("Alat ditandai terhapus");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menghapus alat");
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[440px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {alat ? "Ubah data alat" : "Tambah alat"}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <Field label="Nama alat" required>
            <Input
              value={form.nama_alat}
              maxLength={160}
              placeholder="Contoh: Hematology Analyzer"
              onChange={(e) => set("nama_alat", e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Merek">
              <Input value={form.merek} onChange={(e) => set("merek", e.target.value)} />
            </Field>
            <Field label="Tipe / model">
              <Input value={form.tipe} onChange={(e) => set("tipe", e.target.value)} />
            </Field>
            <Field label="Nomor seri">
              <Input value={form.no_seri} onChange={(e) => set("no_seri", e.target.value)} />
            </Field>
            <Field label="Status" required>
              <Select value={form.status} onChange={(e) => set("status", e.target.value)}>
                {STATUS_ALAT.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Perusahaan vendor">
              <Input
                value={form.perusahaan_vendor}
                onChange={(e) => set("perusahaan_vendor", e.target.value)}
              />
            </Field>
            <Field label="Kontak vendor / teknisi">
              <Input
                value={form.kontak_vendor_teknisi}
                onChange={(e) => set("kontak_vendor_teknisi", e.target.value)}
              />
            </Field>
            <Field label="Lokasi penempatan">
              <Input value={form.lokasi} onChange={(e) => set("lokasi", e.target.value)} />
            </Field>
            <Field label="Bagian">
              <Input
                value={form.bagian}
                placeholder="Contoh: Hematologi"
                onChange={(e) => set("bagian", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Field label="Diterima">
              <Input
                type="date"
                value={form.tgl_diterima}
                onChange={(e) => set("tgl_diterima", e.target.value)}
              />
            </Field>
            <Field label="Mulai dipakai">
              <Input
                type="date"
                value={form.tgl_mulai_pakai}
                onChange={(e) => set("tgl_mulai_pakai", e.target.value)}
              />
            </Field>
            <Field label="Berhenti">
              <Input
                type="date"
                value={form.tgl_berhenti}
                onChange={(e) => set("tgl_berhenti", e.target.value)}
              />
            </Field>
          </div>

          <Field label="Penanggung jawab" hint="Email pengguna yang bertanggung jawab atas alat.">
            <Input
              type="email"
              value={form.penanggung_jawab_email}
              onChange={(e) => set("penanggung_jawab_email", e.target.value)}
            />
          </Field>

          <BerkasField
            label="Foto alat"
            value={form.foto}
            nama={form.foto_nama}
            accept="image/png,image/jpeg,image/webp"
            hint="Disimpan privat di dalam aplikasi."
            onChange={({ berkas, nama }) =>
              setForm((f) => ({ ...f, foto: berkas, foto_nama: nama }))
            }
          />
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border p-3">
          {alat ? (
            <KonfirmasiHapus onConfirm={hapus} judul="Tandai alat terhapus?" />
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button size="sm" onClick={kirim} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Simpan
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}