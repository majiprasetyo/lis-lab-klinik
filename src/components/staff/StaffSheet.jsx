import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { FileText, Loader2, Upload } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/common/Field";
import { KonfirmasiHapus } from "@/components/common/KonfirmasiHapus";
import { simpanData } from "@/lib/server-fns";
import { base44 } from "@/api/base44Client";
import { LAB_ROLES } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";

const KOSONG = {
  nama: "",
  user_email: "",
  jabatan: "",
  profesi: "",
  nik: "",
  ihs_practitioner_id: "",
  dokter_pj_bawaan: false,
  no_str: "",
  str_berlaku: "",
  no_sip: "",
  sip_berlaku: "",
  kewenangan: "",
  berkas: "",
  berkas_nama: "",
};

export function StaffSheet({ open, onOpenChange, staff, onSaved }) {
  const simpan = useServerFn(simpanData);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(staff ? { ...KOSONG, ...staff } : KOSONG);
  }, [open, staff]);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function unggah(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await base44.integrations.Core.UploadPrivateFile({ file });
      setForm((f) => ({ ...f, berkas: res.file_uri, berkas_nama: file.name }));
      toast.success("Berkas terunggah");
    } catch {
      toast.error("Gagal mengunggah berkas");
    } finally {
      setUploading(false);
    }
  }

  async function lihatBerkas() {
    try {
      const res = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: form.berkas });
      window.open(res.signed_url, "_blank", "noopener");
    } catch {
      toast.error("Berkas tidak dapat dibuka");
    }
  }

  async function simpanForm() {
    if (!form.nama.trim()) {
      toast.error("Nama wajib diisi");
      return;
    }
    setSaving(true);
    try {
      const { id, created_date, updated_date, created_by_id, ...data } = form;
      await simpan({
        data: { tabel: "Staff", aksi: staff ? "update" : "create", id: staff?.id, data },
      });
      // Hanya satu dokter PJ bawaan: lepas tanda pada dokter lain.
      if (data.dokter_pj_bawaan === true) {
        const lain = await daftarAktif("Staff", { dokter_pj_bawaan: true }, { limit: 50 });
        for (const s of lain) {
          if (s.id === staff?.id || s.nama === data.nama) continue;
          await simpan({
            data: { tabel: "Staff", aksi: "update", id: s.id, data: { dokter_pj_bawaan: false } },
          });
        }
      }
      toast.success(staff ? "Data staff diperbarui" : "Data staff ditambahkan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan data staff");
    } finally {
      setSaving(false);
    }
  }

  async function hapus() {
    try {
      await simpan({ data: { tabel: "Staff", aksi: "delete", id: staff.id } });
      toast.success("Data staff ditandai terhapus");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menghapus data");
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[420px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {staff ? "Ubah data staff" : "Tambah data staff"}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <Field label="Nama lengkap" required>
            <Input value={form.nama} onChange={(e) => set("nama", e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jabatan">
              <Input value={form.jabatan} onChange={(e) => set("jabatan", e.target.value)} />
            </Field>
            <Field label="Profesi">
              <select
                className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
                value={form.profesi}
                onChange={(e) => set("profesi", e.target.value)}
              >
                <option value="">— Pilih —</option>
                {[
                  "Dokter Spesialis Patologi Klinik",
                  "Dokter Umum",
                  "Analis Kesehatan",
                  "Perawat",
                  "Administrasi",
                  "Lainnya",
                ].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {/^dokter/i.test(form.profesi || "") ? (
            <label className="flex items-start gap-2 rounded border border-border bg-muted/40 p-2.5 text-[12.5px]">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={form.dokter_pj_bawaan === true}
                onChange={(e) => set("dokter_pj_bawaan", e.target.checked)}
              />
              <span>
                <span className="font-semibold">Dokter penanggung jawab bawaan</span>
                <span className="block text-muted-foreground">
                  Otomatis terpilih di setiap order baru pada pendaftaran (tetap bisa diganti).
                </span>
              </span>
            </label>
          ) : null}

          <Field label="Email pengguna" hint="Email akun LIS untuk dikaitkan dengan data staff.">
            <Input
              type="email"
              value={form.user_email}
              onChange={(e) => set("user_email", e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="NIK" hint="16 digit, dipakai mencari ID IHS SATUSEHAT.">
              <Input
                value={form.nik || ""}
                maxLength={16}
                inputMode="numeric"
                onChange={(e) => set("nik", e.target.value.replace(/\D/g, ""))}
              />
            </Field>
            <Field
              label="IHS Practitioner ID"
              hint="Terisi dari pencarian NIK di pratinjau SATUSEHAT."
            >
              <Input
                value={form.ihs_practitioner_id || ""}
                onChange={(e) => set("ihs_practitioner_id", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Nomor STR">
              <Input value={form.no_str} onChange={(e) => set("no_str", e.target.value)} />
            </Field>
            <Field label="STR berlaku sampai">
              <Input
                type="date"
                value={form.str_berlaku || ""}
                onChange={(e) => set("str_berlaku", e.target.value)}
              />
            </Field>
            <Field label="Nomor SIP">
              <Input value={form.no_sip} onChange={(e) => set("no_sip", e.target.value)} />
            </Field>
            <Field label="SIP berlaku sampai">
              <Input
                type="date"
                value={form.sip_berlaku || ""}
                onChange={(e) => set("sip_berlaku", e.target.value)}
              />
            </Field>
          </div>

          <Field label="Kewenangan" hint="Contoh: pemeriksaan hematologi, kimia klinik.">
            <Textarea
              rows={3}
              value={form.kewenangan}
              onChange={(e) => set("kewenangan", e.target.value)}
            />
          </Field>

          <Field label="Berkas" hint="Dokumen STR/SIP (PDF atau gambar), disimpan privat.">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded border border-input bg-white px-2.5 text-[12px] font-semibold text-foreground hover:bg-muted">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Pilih berkas
                <input type="file" className="hidden" onChange={unggah} />
              </label>
              {form.berkas ? (
                <button
                  type="button"
                  onClick={lihatBerkas}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {form.berkas_nama || "Lihat berkas"}
                </button>
              ) : (
                <span className="text-[11px] text-muted-foreground">Belum ada berkas</span>
              )}
            </div>
          </Field>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border p-3">
          {staff ? (
            <KonfirmasiHapus onConfirm={hapus} judul="Tandai data staff terhapus?" />
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button size="sm" onClick={simpanForm} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Simpan
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
