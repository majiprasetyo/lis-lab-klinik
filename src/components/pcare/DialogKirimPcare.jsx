import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, Send, XCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatTanggal, rupiah } from "@/lib/format";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";
import { labelModeKirim, metaStatusPcare } from "@/lib/pcare-bridging";
import { kirimOrderPcareFn, pratinjauKirimPcareFn } from "@/lib/pcare-fns";

/** Pratinjau (dryRun) lalu kirim pelayanan order BPJS ke PCare. */
export function DialogKirimPcare({ orderId, open, onOpenChange, onSelesai }) {
  const pratinjau = useServerFn(pratinjauKirimPcareFn);
  const kirim = useServerFn(kirimOrderPcareFn);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [galat, setGalat] = useState("");
  const [mengirim, setMengirim] = useState(false);
  const [hasil, setHasil] = useState(null);

  useEffect(() => {
    if (!open || !orderId) return undefined;
    let hidup = true;
    setLoading(true);
    setData(null);
    setHasil(null);
    setGalat("");
    pratinjau({ data: { order_id: orderId } })
      .then((r) => {
        if (hidup) setData(r);
      })
      .catch((err) => {
        if (hidup) setGalat(err?.message || "Gagal menyiapkan pratinjau pengiriman.");
      })
      .finally(() => {
        if (hidup) setLoading(false);
      });
    return () => {
      hidup = false;
    };
  }, [open, orderId, pratinjau]);

  async function kirimSekarang() {
    setMengirim(true);
    setGalat("");
    try {
      const res = await kirim({ data: { order_id: orderId } });
      setHasil(res);
      onSelesai?.();
    } catch (err) {
      setGalat(err?.message || "Gagal mengirim ke PCare.");
    } finally {
      setMengirim(false);
    }
  }

  const order = data?.order;
  const items = data?.item || [];
  const langkah = data?.langkah || [];
  const peringatan = data?.peringatan || [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Kirim ke PCare</DialogTitle>
          <DialogDescription>
            Pratinjau payload (dry run) — tidak ada data yang dikirim sebelum tombol kirim ditekan.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="flex items-center gap-2 py-6 text-[13px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Menyiapkan pratinjau…
          </p>
        ) : galat && !hasil ? (
          <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-800">
            {galat}
          </div>
        ) : hasil ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 rounded border border-border bg-muted/40 px-3 py-2">
              <span className="text-[12px] font-semibold">Status akhir:</span>
              <StatusBadge tone={metaStatusPcare(hasil.status).tone}>
                {metaStatusPcare(hasil.status).label}
              </StatusBadge>
              {hasil.pesan ? (
                <span className="text-[11px] text-red-700">{hasil.pesan}</span>
              ) : null}
            </div>
            <ul className="space-y-1">
              {(hasil.langkah || []).map((l, i) => (
                <li
                  key={`${l.kunci}-${i}`}
                  className="flex items-start gap-1.5 rounded border border-border px-2 py-1.5 text-[12px]"
                >
                  {l.ok ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">{l.label}</span>
                    {l.pesan ? (
                      <span className="ml-1 text-muted-foreground">— {l.pesan}</span>
                    ) : null}
                  </span>
                  {l.dilewati ? (
                    <span className="shrink-0 text-[10px] uppercase text-muted-foreground">
                      dilewati
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : order ? (
          <div className="space-y-3">
            <div className="grid gap-x-4 gap-y-1 rounded border border-border bg-card px-3 py-2 text-[12px] sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">Pasien: </span>
                <span className="font-semibold">{order.nama_pasien}</span>
              </p>
              <p>
                <span className="text-muted-foreground">No. lab: </span>
                <span className="tnum font-semibold">{order.no_lab}</span>
              </p>
              <p>
                <span className="text-muted-foreground">No. kartu: </span>
                <span className="tnum">{order.no_kartu_bpjs}</span>
              </p>
              <p>
                <span className="text-muted-foreground">Tanggal: </span>
                <span className="tnum">{formatTanggal(order.tgl_order)}</span>
              </p>
              <p>
                <span className="text-muted-foreground">Layanan: </span>
                {LABEL_LAYANAN_BPJS[order.jenis_layanan_bpjs] || "—"}
              </p>
              <p className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Status PCare: </span>
                <StatusBadge tone={metaStatusPcare(order.pcare_status).tone}>
                  {metaStatusPcare(order.pcare_status).label}
                </StatusBadge>
              </p>
            </div>

            <div className="overflow-x-auto rounded border border-border">
              <table className="w-full min-w-[520px] text-[12px]">
                <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1.5">Pemeriksaan</th>
                    <th className="px-2 py-1.5">Mode</th>
                    <th className="px-2 py-1.5">Nilai hasil</th>
                    <th className="px-2 py-1.5 text-right">Tarif BPJS</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((b) => (
                    <tr key={b.id} className="border-t border-border">
                      <td className="px-2 py-1.5 font-semibold">{b.test_nama}</td>
                      <td className="px-2 py-1.5">
                        <StatusBadge tone={b.mode === "manual" ? "gray" : "blue"}>
                          {labelModeKirim(b.mode)}
                        </StatusBadge>
                      </td>
                      <td className="tnum px-2 py-1.5">{b.nilai === "" ? "—" : b.nilai}</td>
                      <td className="tnum px-2 py-1.5 text-right">{rupiah(b.tarif)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {peringatan.length ? (
              <ul className="space-y-0.5 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[11px] text-yellow-900">
                {peringatan.map((p) => (
                  <li key={p}>• {p}</li>
                ))}
              </ul>
            ) : null}

            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Langkah pengiriman ({langkah.length})
              </p>
              {langkah.map((l) => (
                <details key={l.kunci} className="rounded border border-border px-2 py-1">
                  <summary className="cursor-pointer text-[12px] font-semibold">
                    {l.label}
                    <span className="ml-1 font-mono text-[10px] font-normal text-muted-foreground">
                      {l.method} {l.endpoint}
                    </span>
                    {l.sudah ? (
                      <span className="ml-1 text-[10px] font-normal text-emerald-700">
                        (sudah ok — dilewati)
                      </span>
                    ) : null}
                  </summary>
                  <pre className="mt-1 max-h-40 overflow-auto rounded bg-muted/50 p-2 text-[10px]">
                    {JSON.stringify(l.payload, null, 2)}
                  </pre>
                </details>
              ))}
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {hasil ? "Tutup" : "Batal"}
          </Button>
          {!hasil ? (
            <Button onClick={kirimSekarang} disabled={loading || mengirim || !order}>
              {mengirim ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Kirim sekarang
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}