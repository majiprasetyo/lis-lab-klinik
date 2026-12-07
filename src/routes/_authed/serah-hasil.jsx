import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Handshake } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Input } from "@/components/common/Field";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { TombolKirimPcare } from "@/components/pcare/TombolKirimPcare";
import { metaStatusPcare } from "@/lib/pcare-bridging";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal, formatTanggalWaktu, hariIniJakarta } from "@/lib/format";

export const Route = createFileRoute("/_authed/serah-hasil")({
  component: SerahHasilPage,
  head: () => ({ meta: [{ title: "Serah Hasil · LIS Labkes Purwakarta" }] }),
});

function geser(tgl, hari) {
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

function SerahHasilPage() {
  const navigate = useNavigate();
  const [from, setFrom] = useState(() => geser(hariIniJakarta(), -30));
  const [to, setTo] = useState(() => hariIniJakarta());
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cari, setCari] = useState("");

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const list = await daftarAktif(
        "Order",
        { status: "selesai", tgl_order: { $gte: from, $lte: to } },
        { sort: "-tgl_permintaan", limit: 500 }
      );
      setOrders(list);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    muat();
  }, [muat]);

  const rows = useMemo(() => {
    const q = cari.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        String(o.no_lab || "").toLowerCase().includes(q) ||
        String(o.nama_pasien || "").toLowerCase().includes(q) ||
        String(o.no_rm || "").toLowerCase().includes(q)
    );
  }, [orders, cari]);

  const columns = [
    {
      key: "no_lab",
      header: "No. Lab",
      sortable: true,
      render: (r) => <span className="tnum font-semibold">{r.no_lab}</span>,
    },
    {
      key: "nama_pasien",
      header: "Pasien",
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-semibold">{r.nama_pasien}</p>
          <p className="tnum text-[11px] text-muted-foreground">{r.no_rm || "—"}</p>
        </div>
      ),
    },
    {
      key: "tgl_permintaan",
      header: "Order",
      sortable: true,
      sortValue: (r) => r.tgl_permintaan || "",
      render: (r) => (
        <span className="tnum text-[11px]">{formatTanggalWaktu(r.tgl_permintaan)}</span>
      ),
    },
    { key: "bagian", header: "Bagian", render: (r) => r.bagian || "—" },
    {
      key: "jumlah_tes",
      header: "Tes",
      align: "right",
      render: (r) => <span className="tnum font-semibold">{r.jumlah_tes ?? "—"}</span>,
    },
    { key: "pengirim_nama", header: "Pengirim", render: (r) => r.pengirim_nama || "—" },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge tone="green">Siap diserahkan</StatusBadge>,
    },
    {
      key: "pcare",
      header: "PCare",
      render: (r) =>
        r.penjamin === "bpjs" ? (
          <div className="flex flex-col items-start gap-1" onClick={(e) => e.stopPropagation()}>
            <StatusBadge tone={metaStatusPcare(r.pcare_status).tone}>
              {metaStatusPcare(r.pcare_status).label}
            </StatusBadge>
            <TombolKirimPcare order={r} onSelesai={muat} />
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Serah Hasil"
        description="Order selesai yang hasilnya belum diserahkan kepada pasien, keluarga, atau pengirim"
        actions={
          <span className="inline-flex items-center gap-1.5 rounded border border-border bg-card px-2 py-1 text-[12px]">
            <Handshake className="h-3.5 w-3.5 text-primary" />
            <span className="tnum font-bold">{rows.length}</span>
            <span className="text-muted-foreground">menunggu serah</span>
          </span>
        }
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Dari tanggal" className="w-[140px]">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Sampai" className="w-[140px]">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <p className="ml-auto pb-1 text-[11px] text-muted-foreground">
          Klik baris untuk membuka detail order dan menyerahkan hasil
        </p>
      </div>

      <DataTable
        title="Daftar serah hasil"
        meta={`${formatTanggal(from)} – ${formatTanggal(to)}`}
        columns={columns}
        rows={rows}
        loading={loading}
        search={cari}
        onSearchChange={setCari}
        searchPlaceholder="Cari No. Lab / nama pasien…"
        exportName="serah-hasil"
        emptyTitle="Tidak ada order siap diserahkan"
        emptyText="Order muncul di sini setelah seluruh hasil divalidasi dan nilai kritis dilaporkan."
        onRowClick={(r) => navigate({ to: "/order/$orderId", params: { orderId: r.id } })}
      />
    </div>
  );
}