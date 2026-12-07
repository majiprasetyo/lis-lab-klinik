import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Search, Wallet } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Input } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { canKasir, canLihatKasir } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggalWaktu } from "@/lib/format";
import { metaOrder } from "@/lib/order-meta";
import { metaSumber } from "@/lib/konsul";
import { metaBayar } from "@/lib/kasir";

export const Route = createFileRoute("/_authed/kasir/")({
  component: KasirPage,
  head: () => ({ meta: [{ title: "Kasir · LIS Labkes Purwakarta" }] }),
});

function KasirPage() {
  const { user } = useAuth();
  const boleh = canLihatKasir(user);
  const transaksi = canKasir(user);

  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const kata = q.trim();
      const data = kata.length >= 2
        ? await daftarAktif(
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
        : await daftarAktif(
            "Order",
            { status: "menunggu_bayar" },
            { sort: "-tgl_permintaan", limit: 300 }
          );
      setRows(data);
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    const t = setTimeout(muat, 300);
    return () => clearTimeout(t);
  }, [muat]);

  const antrean = useMemo(
    () => rows.filter((r) => r.status === "menunggu_bayar"),
    [rows]
  );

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
                return (
                  <tr key={o.id} className="border-t border-border align-top">
                    <td className="tnum px-3 py-2 font-semibold">{o.no_lab}</td>
                    <td className="px-3 py-2">
                      <p className="font-semibold">{o.nama_pasien}</p>
                      <p className="tnum text-[11px] text-muted-foreground">{o.no_rm}</p>
                    </td>
                    <td className="tnum px-3 py-2">{formatTanggalWaktu(o.tgl_permintaan)}</td>
                    <td className="px-3 py-2">
                      <StatusBadge tone={sumber.tone}>{sumber.label}</StatusBadge>
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge tone={bayar.tone}>{bayar.label}</StatusBadge>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button asChild size="sm" variant={o.status === "menunggu_bayar" ? "default" : "outline"}>
                        <Link to="/kasir/$orderId" params={{ orderId: o.id }}>
                          <Wallet className="h-3.5 w-3.5" /> {transaksi ? "Tagihan" : "Lihat"}
                        </Link>
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}