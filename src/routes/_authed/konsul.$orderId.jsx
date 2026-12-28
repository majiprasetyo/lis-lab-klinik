import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Printer } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { OrderInfoCards } from "@/components/order/OrderInfoCards";
import { SuratPengantarCard } from "@/components/order/SuratPengantarCard";
import { bolehCetakPermintaan, useCetakPermintaan } from "@/components/order/useCetakPermintaan";
import { Button } from "@/components/ui/button";
import { RiwayatLama } from "@/components/pasien/RiwayatLama";
import { FormKonsul } from "@/components/konsul/FormKonsul";
import { BatalKonsulDialog } from "@/components/konsul/BatalKonsulDialog";
import { base44 } from "@/api/base44Client";
import { daftarAktif } from "@/lib/lab-api";
import { useAuth } from "@/lib/AuthContext";
import { canKonsul } from "@/lib/roles";
import { formatTanggalWaktu } from "@/lib/format";
import { metaOrder } from "@/lib/order-meta";

export const Route = createFileRoute("/_authed/konsul/$orderId")({
  component: KonsulDetail,
  head: () => ({ meta: [{ title: "Konsultasi Dokter · LIS Labkes Purwakarta" }] }),
});

function KonsulDetail() {
  const { orderId } = Route.useParams();
  const { user } = useAuth();
  const boleh = canKonsul(user);
  const navigate = useNavigate();

  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [tests, setTests] = useState([]);
  const [paket, setPaket] = useState([]);
  const [loading, setLoading] = useState(true);
  const [terkirim, setTerkirim] = useState(false);
  const permintaan = useCetakPermintaan(orderId);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const o = await base44.entities.Order.get(orderId).catch(() => null);
      setOrder(o);
      const [it, t, pk] = await Promise.all([
        daftarAktif("OrderItem", { order_id: orderId }, { sort: "bagian", limit: 200 }),
        daftarAktif("Test", {}, { sort: "urutan", limit: 500 }),
        daftarAktif("Paket", { aktif: { $ne: false } }, { sort: "nama", limit: 300 }),
      ]);
      setItems(it);
      setTests(t);
      setPaket(pk);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    muat();
  }, [muat]);

  if (loading) {
    return <p className="text-[13px] text-muted-foreground">Memuat order…</p>;
  }

  if (!order) {
    return (
      <div>
        <Link to="/konsul" className="text-[12px] text-muted-foreground hover:underline">
          ← Antrean konsultasi
        </Link>
        <p className="mt-3 rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Order tidak ditemukan.
        </p>
      </div>
    );
  }

  const m = metaOrder(order.status);
  const menunggu = order.status === "menunggu_konsul";

  return (
    <div>
      <Link
        to="/konsul"
        className="mb-2 inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:underline"
      >
        <ArrowLeft className="h-3 w-3" />
        Antrean konsultasi
      </Link>

      <PageHeader
        title={<span className="tnum">{order.no_lab}</span>}
        description={`${order.nama_pasien} · ${order.no_rm} · ${formatTanggalWaktu(
          order.tgl_permintaan
        )}`}
        actions={
          <div className="flex items-center gap-1.5">
            {order.prioritas === "cito" ? <StatusBadge tone="red">CITO</StatusBadge> : null}
            <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
          </div>
        }
      />

      <OrderInfoCards order={order} />
      <SuratPengantarCard order={order} />
      <RiwayatLama patientId={order.patient_id} ringkas className="mt-3" />

      {!boleh ? (
        <p className="mt-3 rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Halaman ini hanya untuk dokter dan admin laboratorium.
        </p>
      ) : menunggu ? (
        <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
          <Panel
            title="Konsultasi dokter"
            description="Isi anamnesis & diagnosis, lalu pilih pemeriksaan yang diperlukan"
          >
            <FormKonsul
              order={order}
              itemsLama={items}
              tests={tests}
              paket={paket}
              onSelesai={() => {
                setTerkirim(true);
                window.scrollTo(0, 0);
                muat();
              }}
            />
          </Panel>
          <div className="rounded border border-border bg-card p-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Pembatalan
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Bila pasien tidak jadi diperiksa, batalkan konsultasi beserta alasannya.
            </p>
            <div className="mt-2">
              <BatalKonsulDialog
                order={order}
                onSelesai={() => navigate({ to: "/konsul" })}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-3 rounded border border-dashed border-border px-3 py-4 text-[13px] text-muted-foreground">
          <p>
            {terkirim
              ? `Konsultasi tersimpan dan dikirim ke pendaftaran · ${items.length} pemeriksaan.`
              : "Order ini sudah tidak menunggu konsultasi."}{" "}
            {terkirim ? null : (
              <Link
                to="/order/$orderId"
                params={{ orderId: order.id }}
                className="font-semibold text-primary hover:underline"
              >
                Buka detail order
              </Link>
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {bolehCetakPermintaan(order, items) ? (
              <Button size="sm" disabled={permintaan.sibuk} onClick={permintaan.cetak}>
                <Printer className="h-3.5 w-3.5" />
                Cetak permintaan pemeriksaan
              </Button>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => navigate({ to: "/konsul" })}>
              Kembali ke antrean konsultasi
            </Button>
          </div>
          {permintaan.area}
        </div>
      )}
    </div>
  );
}