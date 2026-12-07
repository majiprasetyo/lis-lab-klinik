import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Loader2, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { TabelHasil } from "@/components/hasil/TabelHasil";
import { LaporKritisDialog } from "@/components/hasil/LaporKritisDialog";
import { TombolKirimPcare } from "@/components/pcare/TombolKirimPcare";
import { Button } from "@/components/ui/button";
import { formatTanggalWaktu } from "@/lib/format";
import { usiaTeks } from "@/lib/waktu";
import { daftarValidasiFn, validasiHasilFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/validasi")({
  component: ValidasiPage,
  head: () => ({ meta: [{ title: "Validasi Hasil · LIS Labkes Purwakarta" }] }),
});

function ValidasiPage() {
  const muat = useServerFn(daftarValidasiFn);
  const validasi = useServerFn(validasiHasilFn);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [proses, setProses] = useState("");
  const [antrian, setAntrian] = useState([]);
  const [aktif, setAktif] = useState(null);

  const isi = useCallback(async () => {
    setLoading(true);
    try {
      setData(await muat());
    } catch (err) {
      toast.error(err?.message || "Gagal memuat daftar validasi");
    } finally {
      setLoading(false);
    }
  }, [muat]);

  useEffect(() => {
    isi();
  }, [isi]);

  function mulaiLapor(daftar, order) {
    const q = (daftar || []).map((k) => ({
      order,
      item: {
        test_nama: k.test_nama,
        hasil: { id: k.result_id, nilai_teks: k.nilai, satuan: "" },
      },
    }));
    setAntrian(q);
    setAktif(q[0] || null);
  }

  function lanjut() {
    const sisa = antrian.slice(1);
    setAntrian(sisa);
    setAktif(sisa[0] || null);
  }

  async function lakukan(order) {
    setProses(order.id);
    try {
      const res = await validasi({ data: { order_id: order.id } });
      toast.success(`${res.jumlah} hasil divalidasi`);
      await isi();
      if (res.kritis?.length) mulaiLapor(res.kritis, order);
    } catch (err) {
      toast.error(err?.message || "Gagal memvalidasi hasil");
    } finally {
      setProses("");
    }
  }

  const sip = data?.sip;
  const orders = data?.orders || [];

  return (
    <div>
      <PageHeader
        title="Validasi Hasil"
        description="Hasil terverifikasi menunggu validasi · wajib SIP berlaku pada data Staff"
        actions={
          sip ? (
            <StatusBadge tone={sip.ok ? "green" : "red"}>
              {sip.ok ? `SIP ${sip.no_sip} berlaku` : "SIP tidak valid"}
            </StatusBadge>
          ) : null
        }
      />

      {sip && !sip.ok ? (
        <div className="mb-3 flex items-start gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Validasi dinonaktifkan — {sip.alasan}</span>
        </div>
      ) : null}

      {loading ? (
        <p className="text-[13px] text-muted-foreground">Memuat hasil yang menunggu validasi…</p>
      ) : !orders.length ? (
        <p className="rounded border border-dashed border-border px-3 py-8 text-center text-[13px] text-muted-foreground">
          Tidak ada hasil yang menunggu validasi.
        </p>
      ) : (
        <div className="space-y-3">
          {orders.map((paket) => {
            const order = paket.order;
            const kritis = paket.items.filter((i) => i.hasil?.is_kritis).length;
            return (
              <div key={order.id} className="rounded border border-border bg-card">
                <header className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
                  <p className="tnum text-[13px] font-bold">{order.no_lab}</p>
                  {order.prioritas === "cito" ? <StatusBadge tone="red">Cito</StatusBadge> : null}
                  <p className="text-[13px] font-semibold">{order.nama_pasien}</p>
                  <span className="text-[11px] text-muted-foreground">
                    {order.no_rm} · {order.jenis_kelamin === "P" ? "Perempuan" : "Laki-laki"} ·{" "}
                    {usiaTeks(order.tgl_lahir)}
                  </span>
                  {kritis ? <StatusBadge tone="red">{kritis} kritis</StatusBadge> : null}
                  <span className="ml-auto text-[11px] text-muted-foreground">
                    {formatTanggalWaktu(order.tgl_permintaan)}
                  </span>
                  <Button
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px]"
                    disabled={!sip?.ok || proses === order.id}
                    onClick={() => lakukan(order)}
                    title={sip?.ok ? "Validasi seluruh hasil order ini" : sip?.alasan}
                  >
                    {proses === order.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3 w-3" />
                    )}
                    Validasi semua
                  </Button>
                  {order.penjamin === "bpjs" ? (
                    <TombolKirimPcare order={order} onSelesai={isi} />
                  ) : null}
                </header>
                <div className="p-2">
                  <TabelHasil items={paket.items.filter((i) => i.hasil)} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <LaporKritisDialog
        open={!!aktif}
        onOpenChange={(v) => {
          if (!v) lanjut();
        }}
        item={aktif?.item}
        order={aktif?.order}
        onSaved={isi}
      />
    </div>
  );
}