import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, PlugZap } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { cekSatusehatFn } from "@/lib/server-fns";
import { LABEL_LINGKUNGAN } from "@/lib/satusehat";

/** Uji koneksi: token + GET Organization/{ORG_ID} (hanya baca). */
export function PanelKoneksi({ pengaturan }) {
  const cek = useServerFn(cekSatusehatFn);
  const [busy, setBusy] = useState(false);
  const [hasil, setHasil] = useState(null);

  async function jalankan() {
    setBusy(true);
    try {
      setHasil(await cek());
    } catch (err) {
      toast.error(err?.message || "Gagal menguji koneksi SATUSEHAT");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Cek koneksi"
      description="Meminta token client_credentials lalu membaca Organization dari server. Hanya operasi baca."
      actions={
        <Button
          size="sm"
          className="h-8 gap-1.5 text-[12px]"
          disabled={busy}
          onClick={jalankan}
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
          Cek koneksi
        </Button>
      }
    >
      <p className="text-[11px] leading-snug text-muted-foreground">
        Memakai pengaturan yang tersimpan. Lingkungan aktif:{" "}
        <span className="font-semibold text-foreground">
          {LABEL_LINGKUNGAN[pengaturan?.lingkungan || "sandbox"]}
        </span>
        . Simpan perubahan lingkungan/URL sebelum menguji.
      </p>

      {hasil ? (
        <div className="mt-2.5 space-y-2 rounded border border-border bg-card p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone="blue">{hasil.lingkungan_label}</StatusBadge>
            <StatusBadge tone={hasil.token_ok ? "green" : "red"}>
              Token {hasil.token_ok ? "berhasil" : "gagal"}
            </StatusBadge>
            <StatusBadge tone={hasil.pesan ? "red" : "green"}>
              {hasil.pesan ? "Gagal" : "Berhasil"}
            </StatusBadge>
            <span className="text-[11px] text-muted-foreground">{hasil.ms} ms</span>
            {hasil.http_status ? (
              <span className="text-[11px] text-muted-foreground">HTTP {hasil.http_status}</span>
            ) : null}
          </div>

          <div className="grid gap-1 text-[12px] sm:grid-cols-2">
            <div>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Nama organisasi
              </p>
              <p className="font-semibold">{hasil.organisasi || "—"}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                ID organisasi
              </p>
              <p className="tnum font-semibold">{hasil.organisasi_id || "—"}</p>
            </div>
          </div>

          {hasil.pesan ? (
            <p className="rounded border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] leading-snug text-red-700">
              {hasil.pesan}
            </p>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}