import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Printer, Undo2 } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormBayar } from "@/components/kasir/FormBayar";
import { CetakKwitansi } from "@/components/kasir/CetakKwitansi";
import { useAuth } from "@/lib/AuthContext";
import { canKasir, canLihatKasir } from "@/lib/roles";
import { ajukanPembatalanFn, muatKasirFn, simpanPembayaranFn } from "@/lib/server-fns";
import { formatTanggalWaktu, rupiah } from "@/lib/format";
import { metaOrder } from "@/lib/order-meta";
import { labelJenis, labelMetode, metaBayar } from "@/lib/kasir";

export const Route = createFileRoute("/_authed/kasir/$orderId")({
  component: KasirDetailPage,
  head: () => ({ meta: [{ title: "Tagihan Order · LIS Labkes Purwakarta" }] }),
});

function KasirDetailPage() {
  const { orderId } = Route.useParams();
  const { user } = useAuth();
  const boleh = canLihatKasir(user);
  const transaksi = canKasir(user);

  const muatFn = useServerFn(muatKasirFn);
  const simpanFn = useServerFn(simpanPembayaranFn);
  const batalFn = useServerFn(ajukanPembatalanFn);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cetakId, setCetakId] = useState("");
  const [batal, setBatal] = useState(null);
  const [alasan, setAlasan] = useState("");
  const [refund, setRefund] = useState("");

  const muat = useCallback(async () => {
    try {
      const res = await muatFn({ data: { order_id: orderId } });
      setData(res);
    } catch (err) {
      toast.error(err?.message || "Gagal memuat tagihan.");
    } finally {
      setLoading(false);
    }
  }, [muatFn, orderId]);

  useEffect(() => {
    if (boleh) muat();
  }, [boleh, muat]);

  const kwitansi = useMemo(
    () => (data?.pembayaran || []).find((p) => p.id === cetakId) || null,
    [data, cetakId]
  );

  async function simpan(payload) {
    setBusy(true);
    try {
      const res = await simpanFn({ data: { order_id: orderId, ...payload } });
      toast.success(`Pembayaran tersimpan · ${res.no_kwitansi}`);
      await muat();
      setCetakId(res.id);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan pembayaran.");
    } finally {
      setBusy(false);
    }
  }

  async function kirimBatal() {
    if (!batal) return;
    setBusy(true);
    try {
      await batalFn({
        data: { payment_id: batal.id, alasan, refund: Number(refund) || 0 },
      });
      toast.success("Pengajuan pembatalan dikirim untuk persetujuan admin/pimpinan.");
      setBatal(null);
      setAlasan("");
      setRefund("");
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal mengajukan pembatalan.");
    } finally {
      setBusy(false);
    }
  }

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">Modul kasir tidak tersedia untuk peran Anda.</p>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="flex items-center gap-2 p-6 text-[13px] text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Memuat tagihan…
      </div>
    );
  }

  const { order, rincian, total, jumlahItemBaru, pembayaran, alasan: masterAlasan, instansi, setting } = data;
  const fktp = data.fktp || null;
  const kodeFktp = new Set((fktp?.rincian || []).map((r) => r.kode));
  const totalPasien = fktp ? Number(data.totalPasien) || 0 : total;
  const st = metaOrder(order.status);
  const bayar = metaBayar(order.status_bayar);
  const bisaBayar = transaksi && jumlahItemBaru > 0 && order.status !== "batal";

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Tagihan ${order.no_lab}`}
        description={`${order.nama_pasien} · RM ${order.no_rm}`}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/kasir">
              <ArrowLeft className="h-4 w-4" /> Antrean kasir
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
        <StatusBadge tone={bayar.tone}>{bayar.label}</StatusBadge>
        {order.prioritas === "cito" ? <StatusBadge tone="red">Cito</StatusBadge> : null}
        <span className="text-[12px] text-muted-foreground">
          Permintaan {formatTanggalWaktu(order.tgl_permintaan)}
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
            Rincian pemeriksaan belum ditagihkan
          </p>
          {jumlahItemBaru === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              Semua pemeriksaan order ini sudah masuk tagihan.
            </p>
          ) : (
            <table className="w-full text-[12px]">
              <thead className="text-left text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="py-1">Pemeriksaan</th>
                  <th className="py-1 text-right">Tarif (Rp)</th>
                </tr>
              </thead>
              <tbody>
                {rincian.map((r, i) => (
                  <tr key={`${r.kode}-${i}`} className="border-t border-border">
                    <td className="py-1.5 pr-2">
                      {r.nama}
                      {fktp && kodeFktp.has(r.kode) ? (
                        <span className="ml-1.5 rounded bg-orange-100 px-1 py-0.5 text-[10px] font-semibold text-orange-900">
                          FKTP
                        </span>
                      ) : null}
                    </td>
                    <td className="tnum py-1.5 text-right">{rupiah(r.tarif)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border font-semibold">
                  <td className="py-1.5">Total</td>
                  <td className="tnum py-1.5 text-right">{rupiah(total)}</td>
                </tr>
                {fktp ? (
                  <>
                    <tr className="text-muted-foreground">
                      <td className="py-0.5">Ditagihkan ke {fktp.nama}</td>
                      <td className="tnum py-0.5 text-right">{rupiah(fktp.total)}</td>
                    </tr>
                    <tr className="font-semibold">
                      <td className="py-0.5">Dibayar pasien</td>
                      <td className="tnum py-0.5 text-right">{rupiah(totalPasien)}</td>
                    </tr>
                  </>
                ) : null}
              </tfoot>
            </table>
          )}

          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
            <dt className="text-muted-foreground">Dokter/pengirim</dt>
            <dd>{order.pengirim_nama || "—"}</dd>
            <dt className="text-muted-foreground">Diagnosis</dt>
            <dd>{order.diagnosis_klinis || "—"}</dd>
            <dt className="text-muted-foreground">Faskes perujuk</dt>
            <dd>{order.nama_faskes_perujuk || "—"}</dd>
          </dl>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <p className="mb-3 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
            Pembayaran
          </p>
          {!transaksi ? (
            <p className="text-[13px] text-muted-foreground">
              Anda hanya dapat melihat data pembayaran.
            </p>
          ) : bisaBayar ? (
            <div className="space-y-3">
              {fktp && fktp.rincian.length ? (
                <p className="rounded border border-orange-300 bg-orange-50 px-2.5 py-2 text-[12px] text-orange-900">
                  Rp {rupiah(fktp.total)} otomatis ditagihkan ke <strong>{fktp.nama}</strong>{" "}
                  (masuk tagihan instansi bulanan).
                  {order.no_rujukan ? ` No. rujukan ${order.no_rujukan}.` : ""}
                </p>
              ) : null}
              {fktp && !fktp.rincian.length ? (
                <p className="rounded border border-border bg-muted/50 px-2.5 py-2 text-[12px] text-muted-foreground">
                  Tidak ada tes yang ditanggung {fktp.nama} — seluruhnya dibayar pasien.
                </p>
              ) : null}
              {totalPasien > 0 || !fktp ? (
                <FormBayar
                  data={{ total: totalPasien, alasan: masterAlasan, instansi }}
                  busy={busy}
                  onSimpan={simpan}
                />
              ) : (
                <Button
                  onClick={() => simpan({ jenis_bayar: "tagihan_instansi" })}
                  disabled={busy}
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Catat tagihan ke FKTP
                </Button>
              )}
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">
              {order.status === "batal"
                ? "Order dibatalkan — tidak ada tagihan."
                : "Tidak ada pemeriksaan yang perlu dibayar."}
            </p>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <p className="border-b border-border px-4 py-2 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
          Riwayat pembayaran
        </p>
        {pembayaran.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-muted-foreground">Belum ada pembayaran.</p>
        ) : (
          <div className="divide-y divide-border">
            {pembayaran.map((p) => {
              const mb = metaBayar(p.status);
              return (
                <div key={p.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="tnum font-semibold">{p.no_kwitansi}</p>
                      <StatusBadge tone={mb.tone}>{mb.label}</StatusBadge>
                      {p.batal_status === "diajukan" ? (
                        <StatusBadge tone="yellow">Batal diajukan</StatusBadge>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {formatTanggalWaktu(p.waktu_bayar)} · {labelJenis(p.jenis_bayar)}
                      {p.metode ? ` · ${labelMetode(p.metode)}` : ""} · Rp {rupiah(p.total)}
                    </p>
                    {p.batal_alasan ? (
                      <p className="text-[11px] text-red-700">Batal: {p.batal_alasan}</p>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setCetakId(p.id)}>
                      <Printer className="h-3.5 w-3.5" /> Kwitansi
                    </Button>
                    {transaksi && p.status !== "dibatalkan" && p.batal_status !== "diajukan" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setBatal(p);
                          setRefund(String(p.total || 0));
                        }}
                      >
                        <Undo2 className="h-3.5 w-3.5" /> Ajukan batal
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <CetakKwitansi
        open={!!kwitansi}
        onOpenChange={(v) => !v && setCetakId("")}
        payment={kwitansi}
        setting={setting}
      />

      <Dialog open={!!batal} onOpenChange={(v) => !v && setBatal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ajukan pembatalan {batal?.no_kwitansi}</DialogTitle>
            <DialogDescription>
              Pembatalan berlaku setelah disetujui admin atau pimpinan. Pembayaran tetap tersimpan dan
              kwitansi ditandai BATAL.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Alasan pembatalan" required>
              <QuickTextTextarea
                kunci="kasir.alasan_batal"
                rows={3}
                value={alasan}
                onChange={setAlasan}
              />
            </Field>
            <Field label="Jumlah refund (Rp)">
              <Input type="number" min="0" value={refund} onChange={(e) => setRefund(e.target.value)} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatal(null)}>
              Batal
            </Button>
            <Button onClick={kirimBatal} disabled={busy || alasan.trim().length < 5}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Ajukan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}