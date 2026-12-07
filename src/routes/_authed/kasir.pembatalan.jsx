import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Loader2, X } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { canSetujuiBatal } from "@/lib/roles";
import { setujuiPembatalanFn } from "@/lib/server-fns";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggalWaktu, rupiah } from "@/lib/format";
import { labelJenis, labelMetode } from "@/lib/kasir";

export const Route = createFileRoute("/_authed/kasir/pembatalan")({
  component: PembatalanPage,
  head: () => ({ meta: [{ title: "Pembatalan Pembayaran · LIS Labkes Purwakarta" }] }),
});

function PembatalanPage() {
  const { user } = useAuth();
  const boleh = canSetujuiBatal(user);
  const setujuiFn = useServerFn(setujuiPembatalanFn);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const data = await daftarAktif(
        "Payment",
        { batal_status: "diajukan" },
        { sort: "-batal_diajukan_waktu", limit: 200 }
      );
      setRows(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (boleh) muat();
  }, [boleh, muat]);

  async function putus(id, setuju) {
    setBusy(id);
    try {
      await setujuiFn({ data: { payment_id: id, setuju } });
      toast.success(setuju ? "Pembatalan disetujui." : "Pengajuan pembatalan ditolak.");
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal memproses pembatalan.");
    } finally {
      setBusy("");
    }
  }

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">Hanya admin atau pimpinan yang dapat menyetujui pembatalan.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pembatalan Pembayaran"
        description="Pengajuan pembatalan dari kasir menunggu persetujuan admin atau pimpinan."
      />

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table className="w-full text-[12px]">
          <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Kwitansi</th>
              <th className="px-3 py-2">Pasien</th>
              <th className="px-3 py-2">Pembayaran</th>
              <th className="px-3 py-2">Alasan / refund</th>
              <th className="px-3 py-2">Diajukan</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                  Memuat pengajuan…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  Tidak ada pengajuan pembatalan.
                </td>
              </tr>
            ) : (
              rows.map((p) => (
                <tr key={p.id} className="border-t border-border align-top">
                  <td className="tnum px-3 py-2 font-semibold">{p.no_kwitansi}</td>
                  <td className="px-3 py-2">
                    <p className="font-semibold">{p.nama_pasien}</p>
                    <p className="tnum text-[11px] text-muted-foreground">{p.no_lab}</p>
                  </td>
                  <td className="px-3 py-2">
                    {labelJenis(p.jenis_bayar)}
                    {p.metode ? ` · ${labelMetode(p.metode)}` : ""}
                    <p className="tnum text-[11px]">Rp {rupiah(p.total)}</p>
                  </td>
                  <td className="px-3 py-2">
                    <p>{p.batal_alasan}</p>
                    <StatusBadge tone="yellow">Refund Rp {rupiah(p.refund || 0)}</StatusBadge>
                  </td>
                  <td className="px-3 py-2 text-[11px]">
                    {p.batal_diajukan_oleh}
                    <br />
                    {formatTanggalWaktu(p.batal_diajukan_waktu)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" onClick={() => putus(p.id, true)} disabled={busy === p.id}>
                        {busy === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                        Setujui
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => putus(p.id, false)} disabled={busy === p.id}>
                        <X className="h-3.5 w-3.5" /> Tolak
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}