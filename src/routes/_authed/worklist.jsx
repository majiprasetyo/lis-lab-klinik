import { STATUS_SIAP_PERIKSA, tanpaSpesimen } from "@/lib/spesimen";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ClipboardCheck } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggalWaktu, hariIniJakarta } from "@/lib/format";
import { urutkanOrder } from "@/lib/order-meta";
import { namaBersapaan } from "@/lib/pasien";

export const Route = createFileRoute("/_authed/worklist")({
  component: WorklistPage,
  head: () => ({ meta: [{ title: "Worklist Hasil · LIS Labkes Purwakarta" }] }),
});

const BAGIAN = [
  "Hematologi",
  "Kimia Klinik",
  "Urinalisis",
  "Feses",
  "Imunoserologi",
  "Molekuler",
  "Mikrobiologi",
  "Toksikologi",
  "Pemeriksaan Umum",
];

const STATUS = [
  { key: "all", label: "Semua" },
  { key: "belum", label: "Belum diisi" },
  { key: "diperiksa", label: "Diperiksa" },
  { key: "diverifikasi", label: "Diverifikasi" },
  { key: "divalidasi", label: "Divalidasi" },
];

function geser(tgl, hari) {
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

function hasilUntuk(hasilMap, itemId) {
  return hasilMap.get(itemId) || null;
}

function WorklistPage() {
  const navigate = useNavigate();
  const [from, setFrom] = useState(() => geser(hariIniJakarta(), -6));
  const [to, setTo] = useState(() => hariIniJakarta());
  const [bagian, setBagian] = useState("all");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const orders = await daftarAktif(
        "Order",
        { tgl_order: { $gte: from, $lte: to } },
        { sort: "-tgl_permintaan", limit: 300 }
      );
      const ids = orders.map((o) => o.id);
      if (!ids.length) {
        setRows([]);
        return;
      }
      const [items, specimens, results] = await Promise.all([
        daftarAktif("OrderItem", { order_id: { $in: ids } }, { sort: "bagian", limit: 1000 }),
        daftarAktif("Specimen", { order_id: { $in: ids } }, { sort: "created_date", limit: 1000 }),
        daftarAktif("Result", { order_id: { $in: ids } }, { sort: "-versi", limit: 1000 }),
      ]);

      const hasilMap = new Map();
      results
        .filter((r) => r.status !== "direvisi")
        .forEach((r) => {
          const ada = hasilMap.get(r.order_item_id);
          if (!ada || (r.versi || 1) > (ada.versi || 1)) hasilMap.set(r.order_item_id, r);
        });

      const paket = orders
        .map((order) => {
          const jenisTerima = new Set(
            specimens
              .filter(
                (s) =>
                  s.order_id === order.id &&
                  (s.status === "diterima" || s.status === "dibuang")
              )
              .map((s) => s.jenis_spesimen)
          );
          // Pemeriksaan langsung (tanpa spesimen) siap dikerjakan begitu order dibayar.
          const siapLangsung = STATUS_SIAP_PERIKSA.includes(order.status);
          const milik = items.filter(
            (i) =>
              i.order_id === order.id &&
              (tanpaSpesimen(i.jenis_spesimen)
                ? siapLangsung
                : jenisTerima.has(i.jenis_spesimen) || (!i.jenis_spesimen && jenisTerima.size > 0))
          );
          if (!milik.length) return null;
          return { ...order, daftarItem: milik, hasilMap };
        })
        .filter(Boolean)
        .sort(urutkanOrder);

      setRows(paket);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    muat();
  }, [muat]);

  const kandidat = useMemo(
    () =>
      rows.map((row) => ({
        ...row,
        tampilItem: row.daftarItem.filter((i) => bagian === "all" || i.bagian === bagian),
      })),
    [rows, bagian]
  );

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return kandidat
      .map((row) => ({
        ...row,
        tampilItem: row.tampilItem.filter((i) => {
          if (status === "all") return true;
          const h = hasilUntuk(row.hasilMap, i.id);
          return status === "belum" ? !h : h?.status === status;
        }),
      }))
      .filter((row) => row.tampilItem.length > 0)
      .filter((row) => {
        if (!kata) return true;
        return [row.no_lab, row.nama_pasien, row.no_rm].some((v) =>
          String(v || "").toLowerCase().includes(kata)
        );
      });
  }, [kandidat, status, q]);

  const hitung = useCallback(
    (key) => {
      let n = 0;
      kandidat.forEach((row) => {
        row.tampilItem.forEach((i) => {
          const h = hasilUntuk(row.hasilMap, i.id);
          if (key === "all") n += 1;
          else if (key === "belum" && !h) n += 1;
          else if (h?.status === key) n += 1;
        });
      });
      return n;
    },
    [kandidat]
  );

  const columns = [
    {
      key: "no_lab",
      header: "No. lab",
      sortable: true,
      sortValue: (r) => r.no_lab,
      render: (r) => (
        <div className="space-y-0.5">
          <p className="tnum font-semibold">{r.no_lab}</p>
          {r.prioritas === "cito" ? <StatusBadge tone="red">Cito</StatusBadge> : null}
        </div>
      ),
    },
    {
      key: "nama_pasien",
      header: "Pasien",
      sortable: true,
      sortValue: (r) => r.nama_pasien,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{namaBersapaan(r)}</p>
          <p className="tnum truncate text-[11px] text-muted-foreground">{r.no_rm}</p>
        </div>
      ),
    },
    {
      key: "bagian",
      header: "Bagian",
      render: (r) => (
        <span className="block max-w-[150px] truncate">
          {[...new Set(r.tampilItem.map((i) => i.bagian).filter(Boolean))].join(", ") || "—"}
        </span>
      ),
    },
    {
      key: "tes",
      header: "Pemeriksaan",
      render: (r) => (
        <div className="min-w-0">
          <p className="text-[12px] font-semibold">{r.tampilItem.length} tes</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {r.tampilItem.map((i) => i.test_nama).join(", ")}
          </p>
        </div>
      ),
    },
    {
      key: "progres",
      header: "Progres",
      render: (r) => {
        const belum = r.tampilItem.filter((i) => !hasilUntuk(r.hasilMap, i.id)).length;
        const diperiksa = r.tampilItem.filter(
          (i) => hasilUntuk(r.hasilMap, i.id)?.status === "diperiksa"
        ).length;
        const verif = r.tampilItem.filter(
          (i) => hasilUntuk(r.hasilMap, i.id)?.status === "diverifikasi"
        ).length;
        const valid = r.tampilItem.filter(
          (i) => hasilUntuk(r.hasilMap, i.id)?.status === "divalidasi"
        ).length;
        return (
          <div className="flex flex-wrap gap-1">
            {belum ? <StatusBadge tone="gray">{belum} belum</StatusBadge> : null}
            {diperiksa ? <StatusBadge tone="yellow">{diperiksa} diperiksa</StatusBadge> : null}
            {verif ? <StatusBadge tone="blue">{verif} verifikasi</StatusBadge> : null}
            {valid ? <StatusBadge tone="green">{valid} validasi</StatusBadge> : null}
          </div>
        );
      },
    },
    {
      key: "tgl_permintaan",
      header: "Permintaan",
      sortable: true,
      sortValue: (r) => r.tgl_permintaan,
      render: (r) => <span className="tnum">{formatTanggalWaktu(r.tgl_permintaan)}</span>,
    },
    {
      key: "aksi",
      header: "",
      width: 96,
      render: (r) => (
        <Button
          size="sm"
          className="h-7 gap-1 px-2 text-[11px]"
          onClick={(e) => {
            e.stopPropagation();
            navigate({ to: "/input-hasil/$orderId", params: { orderId: r.id } });
          }}
        >
          <ClipboardCheck className="h-3 w-3" />
          Input
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Worklist Hasil"
        description="Pemeriksaan dengan spesimen diterima, plus pemeriksaan langsung tanpa spesimen yang sudah dibayar · cito di atas dan ditandai merah"
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Dari tanggal" className="w-[140px]">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Sampai" className="w-[140px]">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Bagian" className="w-[180px]">
          <Select value={bagian} onChange={(e) => setBagian(e.target.value)}>
            <option value="all">Semua bagian</option>
            {BAGIAN.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status hasil" className="w-[170px]">
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
        <p className="ml-auto pb-1 text-[11px] text-muted-foreground">
          {tampil.length} order · {hitung("belum")} hasil belum diisi
        </p>
      </div>

      <DataTable
        title="Worklist pemeriksaan"
        meta={`${tampil.length} order siap diperiksa`}
        filters={STATUS.map((s) => ({ key: s.key, label: s.label, count: hitung(s.key) }))}
        activeFilter={status}
        onFilterChange={setStatus}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari no. lab, nama, no. RM…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowDanger={(r) => r.prioritas === "cito"}
        onRowClick={(r) => navigate({ to: "/input-hasil/$orderId", params: { orderId: r.id } })}
        exportName="worklist-hasil"
        emptyTitle="Tidak ada pemeriksaan"
        emptyText="Ubah rentang tanggal, bagian, atau status — worklist hanya memuat order dengan spesimen diterima atau pemeriksaan langsung yang sudah dibayar."
      />
    </div>
  );
}