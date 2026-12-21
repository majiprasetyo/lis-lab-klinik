import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Building2, CheckCheck, Loader2, Search, Wallet } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Input } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/lib/AuthContext";
import { canKasir, canLihatKasir, isAdmin } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggalWaktu, rupiah } from "@/lib/format";
import { metaOrder } from "@/lib/order-meta";
import { metaSumber } from "@/lib/konsul";
import { metaBayar } from "@/lib/kasir";
import { PanelQrisMasuk } from "@/components/kasir/PanelQrisMasuk";
import { catatFktpNolMassalFn, daftarFktpNolKasirFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/kasir/")({
  component: KasirPage,
  head: () => ({ meta: [{ title: "Kasir · LIS Labkes Purwakarta" }] }),
});

function KasirPage() {
  const { user } = useAuth();
  const boleh = canLihatKasir(user);
  const transaksi = canKasir(user);

  const muatFktpNolFn = useServerFn(daftarFktpNolKasirFn);
  const catatFktpMassalFn = useServerFn(catatFktpNolMassalFn);

  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [fktpNol, setFktpNol] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyFktpId, setBusyFktpId] = useState("");
  const [busyMassal, setBusyMassal] = useState(false);
  const [konfirmasiMassal, setKonfirmasiMassal] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const kata = q.trim();
      const [data, resFktp] = await Promise.all([
        kata.length >= 2
          ? daftarAktif(
              "Order",
              {
                $or: [
                  { no_lab: { $regex: kata } },
                  { nama_pasien: { $regex: kata } },
                  { no_rm: { $regex: kata } },
                ],
              },
              { sort: "-tgl_permintaan", limit: 100 }
            )
          : daftarAktif(
              "Order",
              { status: "menunggu_bayar" },
              { sort: "-tgl_permintaan", limit: 300 }
            ),
        muatFktpNolFn().catch(() => ({ items: [] })),
      ]);
      setRows(data);
      setFktpNol(resFktp?.items || []);
    } finally {
      setLoading(false);
    }
  }, [q, muatFktpNolFn]);

  useEffect(() => {
    const t = setTimeout(muat, 300);
    return () => clearTimeout(t);
  }, [muat]);

  const antrean = useMemo(() => rows.filter((r) => r.status === "menunggu_bayar"), [rows]);
  const petaFktpNol = useMemo(
    () => new Map(fktpNol.map((item) => [item.order_id, item])),
    [fktpNol]
  );
  const totalFktpNol = useMemo(
    () => fktpNol.reduce((n, item) => n + (Number(item.total_fktp) || 0), 0),
    [fktpNol]
  );

  async function catatSatuFktp(item) {
    setBusyFktpId(item.order_id);
    try {
      const res = await catatFktpMassalFn({ data: { order_ids: [item.order_id] } });
      if (res.jumlah > 0) {
        toast.success(
          `${item.no_lab} dicatat ke tagihan ${item.fktp_nama} · masuk antrean sampling`
        );
      } else if (res.dilewati?.length) {
        toast.warning(res.dilewati[0].alasan || "Order tidak dapat dicatat otomatis.");
      }
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal mencatat tagihan FKTP.");
    } finally {
      setBusyFktpId("");
    }
  }

  async function catatSemuaFktp() {
    const ids = fktpNol.map((item) => item.order_id);
    if (!ids.length) return;
    setBusyMassal(true);
    try {
      const res = await catatFktpMassalFn({ data: { order_ids: ids } });
      if (res.jumlah > 0) {
        toast.success(
          `${res.jumlah} order FKTP Rp 0 dicatat (Rp ${rupiah(res.total_fktp)}) · masuk antrean sampling`
        );
      }
      if (res.dilewati?.length) {
        toast.warning(
          `${res.dilewati.length} order dilewati (${res.dilewati
            .slice(0, 3)
            .map((d) => d.no_lab)
            .join(", ")}${res.dilewati.length > 3 ? ", …" : ""})`
        );
      }
      setKonfirmasiMassal(false);
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal mencatat tagihan FKTP massal.");
    } finally {
      setBusyMassal(false);
    }
  }

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">Modul kasir tidak tersedia untuk peran Anda.</p>
        <p className="mt-1 text-[12px] text-muted-foreground">
          Hubungi admin bila Anda memerlukan akses kasir.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Kasir"
        description="Antrean tagihan pasien. Pembayaran dilakukan sebelum pengambilan sampel."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/kasir/rekap">Rekap & Setoran</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/tagihan-instansi">Tagihan Instansi</Link>
            </Button>
          </div>
        }
      />

      <PanelQrisMasuk admin={isAdmin(user)} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Cari no. lab, nama pasien, atau no. RM"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <StatusBadge tone="yellow">{antrean.length} order menunggu bayar</StatusBadge>
        {transaksi && fktpNol.length > 0 ? (
          <Button
            type="button"
            size="sm"
            className="ml-auto gap-1.5 bg-orange-600 text-white hover:bg-orange-700"
            disabled={busyMassal || Boolean(busyFktpId)}
            onClick={() => setKonfirmasiMassal(true)}
            title="Catat sekaligus semua order FKTP mitra yang 100% ditanggung FKTP (biaya pasien Rp 0)"
          >
            {busyMassal ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCheck className="h-3.5 w-3.5" />
            )}
            Catat semua FKTP Rp 0 ({fktpNol.length} order)
          </Button>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table className="w-full text-[12px]">
          <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">No. lab</th>
              <th className="px-3 py-2">Pasien</th>
              <th className="px-3 py-2">Permintaan</th>
              <th className="px-3 py-2">Sumber</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Bayar</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                  Memuat antrean…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">
                  Tidak ada order yang menunggu pembayaran.
                </td>
              </tr>
            ) : (
              rows.map((o) => {
                const st = metaOrder(o.status);
                const bayar = metaBayar(o.status_bayar);
                const sumber = metaSumber(o.sumber_permintaan);
                const infoFktp = petaFktpNol.get(o.id) || null;
                return (
                  <tr key={o.id} className="border-t border-border align-top">
                    <td className="tnum px-3 py-2 font-semibold">{o.no_lab}</td>
                    <td className="px-3 py-2">
                      <p className="font-semibold">{o.nama_pasien}</p>
                      <p className="tnum text-[11px] text-muted-foreground">{o.no_rm}</p>
                    </td>
                    <td className="tnum px-3 py-2">{formatTanggalWaktu(o.tgl_permintaan)}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <StatusBadge tone={sumber.tone}>{sumber.label}</StatusBadge>
                        {infoFktp ? (
                          <StatusBadge tone="orange" title={`Ditanggung penuh ${infoFktp.fktp_nama}`}>
                            FKTP Rp 0
                          </StatusBadge>
                        ) : null}
                      </div>
                      {infoFktp ? (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {infoFktp.fktp_nama} · Rp {rupiah(infoFktp.total_fktp)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge tone={bayar.tone}>{bayar.label}</StatusBadge>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {transaksi && infoFktp ? (
                          <Button
                            type="button"
                            size="sm"
                            className="gap-1 bg-orange-600 text-white hover:bg-orange-700"
                            disabled={busyMassal || busyFktpId === o.id}
                            onClick={() => catatSatuFktp(infoFktp)}
                            title={`Catat langsung ke tagihan ${infoFktp.fktp_nama} tanpa membuka detail`}
                          >
                            {busyFktpId === o.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Building2 className="h-3.5 w-3.5" />
                            )}
                            Catat FKTP
                          </Button>
                        ) : null}
                        <Button
                          asChild
                          size="sm"
                          variant={
                            o.status === "menunggu_bayar" && !infoFktp ? "default" : "outline"
                          }
                        >
                          <Link to="/kasir/$orderId" params={{ orderId: o.id }}>
                            <Wallet className="h-3.5 w-3.5" /> {transaksi ? "Tagihan" : "Lihat"}
                          </Link>
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <AlertDialog
        open={konfirmasiMassal}
        onOpenChange={(v) => {
          if (!busyMassal) setKonfirmasiMassal(v);
        }}
      >
        <AlertDialogContent className="max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Catat {fktpNol.length} order FKTP Rp 0 sekaligus?</AlertDialogTitle>
            <AlertDialogDescription>
              Seluruh order di bawah ini 100% ditanggung FKTP mitra (biaya pasien Rp 0). Setiap
              order akan dibuatkan catatan tagihan instansi dan langsung masuk ke antrean sampling.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 text-[12px]">
            <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded border border-border">
              {fktpNol.map((item) => (
                <li key={item.order_id} className="flex items-center gap-2 px-2.5 py-1.5">
                  <span className="tnum font-semibold">{item.no_lab}</span>
                  <span className="min-w-0 flex-1 truncate">{item.nama_pasien}</span>
                  <span className="text-[11px] text-muted-foreground">{item.fktp_nama}</span>
                  <span className="tnum font-semibold">Rp {rupiah(item.total_fktp)}</span>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between rounded bg-orange-50 px-3 py-2 font-semibold text-orange-950">
              <span>Total ditagihkan ke FKTP</span>
              <span className="tnum">Rp {rupiah(totalFktpNol)}</span>
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busyMassal}>Batal</AlertDialogCancel>
            <Button
              size="sm"
              className="gap-1.5 bg-orange-600 text-white hover:bg-orange-700"
              disabled={busyMassal}
              onClick={catatSemuaFktp}
            >
              {busyMassal ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              {busyMassal ? "Mencatat…" : `Catat ${fktpNol.length} order FKTP`}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
