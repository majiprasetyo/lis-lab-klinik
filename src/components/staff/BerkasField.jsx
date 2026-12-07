import { useState } from "react";
import { toast } from "sonner";
import { FileText, Loader2, Upload } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Field } from "@/components/common/Field";

/** Tautan untuk membuka berkas privat (signed URL jangka pendek). */
export function BukaBerkas({ value, nama }) {
  if (!value) return <span className="text-[11px] text-muted-foreground">—</span>;

  async function lihat() {
    try {
      const res = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: value });
      window.open(res.signed_url, "_blank", "noopener");
    } catch {
      toast.error("Berkas tidak dapat dibuka");
    }
  }

  return (
    <button
      type="button"
      onClick={lihat}
      className="inline-flex max-w-[160px] items-center gap-1 truncate text-[11px] font-semibold text-primary hover:underline"
    >
      <FileText className="h-3 w-3 shrink-0" />
      <span className="truncate">{nama || "Berkas"}</span>
    </button>
  );
}

/** Unggah & lihat berkas privat (file pegawai/alat). */
export function BerkasField({
  label = "Berkas",
  value,
  nama,
  onChange,
  hint,
  bolehUbah = true,
  accept,
}) {
  const [uploading, setUploading] = useState(false);

  async function unggah(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await base44.integrations.Core.UploadPrivateFile({ file });
      onChange({ berkas: res.file_uri, nama: file.name });
      toast.success("Berkas terunggah");
    } catch {
      toast.error("Gagal mengunggah berkas");
    } finally {
      setUploading(false);
    }
  }

  async function lihat() {
    try {
      const res = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: value });
      window.open(res.signed_url, "_blank", "noopener");
    } catch {
      toast.error("Berkas tidak dapat dibuka");
    }
  }

  return (
    <Field label={label} hint={hint}>
      <div className="flex flex-wrap items-center gap-2">
        {bolehUbah ? (
          <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded border border-input bg-white px-2.5 text-[12px] font-semibold text-foreground hover:bg-muted">
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            Pilih berkas
            <input type="file" accept={accept} className="hidden" onChange={unggah} />
          </label>
        ) : null}
        {value ? (
          <button
            type="button"
            onClick={lihat}
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline"
          >
            <FileText className="h-3.5 w-3.5" />
            {nama || "Lihat berkas"}
          </button>
        ) : (
          <span className="text-[11px] text-muted-foreground">Belum ada berkas</span>
        )}
        {bolehUbah && value ? (
          <button
            type="button"
            onClick={() => onChange({ berkas: "", nama: "" })}
            className="text-[11px] text-muted-foreground hover:text-red-600"
          >
            Hapus
          </button>
        ) : null}
      </div>
    </Field>
  );
}