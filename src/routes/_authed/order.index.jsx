import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input, Field } from "@/components/common/Field";
import { useAuth } from "@/lib/AuthContext";
import { canRegister } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggalWaktu } from "@/lib/format";
import { tanggalJakarta } from "@/lib/waktu";
import { ORDER_STATUS, metaOrder, urutkanOrder } from "@/lib/order-meta";
import { metaBayar } from "@/lib/kasir";
import { metaPcare } from "@/lib/pcare";
import { metaStatusPcare } from "@/lib/pcare-bridging";
import { namaBersapaan } from "@/lib/pasien";
import { SUMBER_PERMINTAAN, metaSumber } from "@/lib/konsul";

export const Route = createFileRoute("/_authed/order/")({
  component: OrderPage,
  head: () => ({ meta: [{ title: "Daftar Order · LIS Labkes Purwakarta" }] }),
});

function geser(tgl, hari) {
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

function OrderPage() {
  const { user } = useAuth();
  const boleh = canRegister(user);
  const navigate = useNavigate();

  const [from, setFrom] = useState(() => geser(tanggalJakarta(), -6));
  const [to, setTo] = useState(() => tanggalJakarta());
  const [status, setStatus] = useState("all");
  const [prioritas, setPrioritas] = useState("all");
  const [bagian, setBagian] = useState("all");
  const [sumber, setSumber] = useState("all");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [kritisBelum, setKritisBelum] = useState(new Set());
  const [loading, setLoading] = useState(true);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const daftar = await daftarAktif(
        "Order",
        { tgl_order: { $gte: from, $lte: to } },
        { sort: "-tgl_permintaan", limit: 500 }
      );
      setRows(daftar);

      const ids = daftar.map((o) => o.id);
      if (!ids.length) {
        setKritisBelum(new Set());
        return;
      }
      const [kritis, laporan] = await Promise.all([
        daftarAktif(
          "Result",
          { order_id: { $in: ids }, is_kritis: true, status: "divalidasi" },
          { limit: 500 }
        ),
        daftarAktif("CriticalReport", { order_id: { $in: ids } }, { limit: 500 }),
      ]).catch(() => [[], []]);
      const dilapor = new Set(laporan.map((l) => l.result_id));
      setKritisBelum(
        new Set(kritis.filter((k) => !dilapor.has(k.id)).map((k) => k.order_id))
      );
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    muat();
  }, [muat]);

  const opsiBagian = useMemo(() => {
    const set = new Set();
    rows.forEach((o) =>
      String(o.bagian || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((b) => set.add(b))
    );
    return [...set].sort();
  }, [rows]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows
      .filter((o) => status === "all" || o.status === status)
      .filter((o) => prioritas === "all" || o.prioritas === prioritas)
      .filter((o) => bagian === "all" || String(o.bagian || "").includes(bagian))
      .filter((o) => sumber === "all" || o.sumber_permintaan === sumber)
      .filter((o) => {
        if (!kata) return true;
        return [o.no_lab, o.nama_pasien, o.no_rm].some((v) =>
          String(v || "").toLowerCase().includes(kata)
        );
      })
      .sort(urutkanOrder);
  }, [rows, status, prioritas, bagian, sumber, q]);

  const jumlahCito = useMemo(
    () => tampil.filter((o) => o.prioritas === "cito").length,
    [tampil]
  );

  const perluUlang = useMemo(
    () => tampil.filter((o) => o.status === "perlu_sampel_ulang").length,
    [tampil]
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
          {kritisBelum.has(r.id) ? (
            <StatusBadge tone="red">Kritis belum dilapor</StatusBadge>
          ) : null}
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
      key: "tgl_permintaan",
      header: "Permintaan",
      sortable: true,
      sortValue: (r) => r.tgl_permintaan,
      render: (r) => <span className="tnum">{formatTanggalWaktu(r.tgl_permintaan)}</span>,
    },
    {
      key: "bagian",
      header: "Bagian",
      render: (r) => (
        <span className="block max-w-[180px] truncate">{r.bagian || "—"}</span>
      ),
    },
    {
      key: "jumlah_tes",
      header: "Tes",
      width: 56,
      align: "right",
      numeric: true,
      render: (r) => r.jumlah_tes ?? "—",
    },
    {
      key: "sumber_permintaan",
      header: "Sumber",
      render: (r) => {
        const s = metaSumber(r.sumber_permintaan);
        return <StatusBadge tone={s.tone}>{s.label}</StatusBadge>;
      },
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => {
        const m = metaOrder(r.status);
        return (
          <div className="flex flex-wrap gap-1">
            <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
            {r.status_bayar ? (
              <StatusBadge tone={metaBayar(r.status_bayar).tone}>
                {metaBayar(r.status_bayar).label}
              </StatusBadge>
            ) : null}
            {r.penjamin === "fktp_mitra" ? (
              <StatusBadge tone="orange">FKTP mitra</StatusBadge>
            ) : null}
            {r.penjamin === "bpjs" ? (
              <StatusBadge tone={metaPcare(r.pcare_cek_status).tone}>
                {metaPcare(r.pcare_cek_status).label}
              </StatusBadge>
            ) : null}
            {r.penjamin === "bpjs" ? (
              <StatusBadge tone={metaStatusPcare(r.pcare_status).tone}>
                {metaStatusPcare(r.pcare_status).label}
              </StatusBadge>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "pengirim_nama",
      header: "Pengirim",
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate">{r.pengirim_nama || "—"}</p>
          <p className="tnum truncate text-[11px] text-muted-foreground">
            {r.pengirim_telp || ""}
          </p>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Daftar Order"
        description="Order pemeriksaan laboratorium · cito ditandai merah dan tampil di atas"
        actions={
          boleh ? (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              onClick={() => navigate({ to: "/pendaftaran" })}
            >
              <Plus className="h-3.5 w-3.5" />
              Order baru
            </Button>
          ) : null
        }
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Dari tanggal" className="w-[140px]">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Sampai" className="w-[140px]">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Status" className="w-[150px]">
          <select
            className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">Semua status</option>
            {ORDER_STATUS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Prioritas" className="w-[120px]">
          <select
            className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
            value={prioritas}
            onChange={(e) => setPrioritas(e.target.value)}
          >
            <option value="all">Semua</option>
            <option value="cito">Cito</option>
            <option value="rutin">Rutin</option>
          </select>
        </Field>
        <Field label="Bagian" className="w-[170px]">
          <select
            className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
            value={bagian}
            onChange={(e) => setBagian(e.target.value)}
          >
            <option value="all">Semua bagian</option>
            {opsiBagian.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Sumber permintaan" className="w-[180px]">
          <select
            className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
            value={sumber}
            onChange={(e) => setSumber(e.target.value)}
          >
            <option value="all">Semua sumber</option>
            {SUMBER_PERMINTAAN.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <p className="ml-auto pb-1 text-[11px] text-muted-foreground">
          {tampil.length} order · {jumlahCito} cito
          {perluUlang ? (
            <span className="ml-1 font-semibold text-red-700">
              · {perluUlang} perlu sampel ulang
            </span>
          ) : null}
          {kritisBelum.size ? (
            <span className="ml-1 font-semibold text-red-700">
              · {kritisBelum.size} kritis belum dilapor
            </span>
          ) : null}
        </p>
      </div>

      {perluUlang ? (
        <div className="mb-3 flex items-start gap-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {perluUlang} order perlu sampel ulang — buka order untuk membuat spesimen baru dan
            mencetak label.
          </span>
        </div>
      ) : null}

      <DataTable
        title="Order laboratorium"
        meta={`${tampil.length} order pada rentang tanggal terpilih`}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari no. lab, nama, no. RM…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowDanger={(r) =>
          r.prioritas === "cito" ||
          r.status === "perlu_sampel_ulang" ||
          kritisBelum.has(r.id)
        }
        onRowClick={(r) => navigate({ to: "/order/$orderId", params: { orderId: r.id } })}
        exportName="daftar-order"
        emptyTitle="Tidak ada order"
        emptyText="Ubah rentang tanggal atau buat order baru."
      />
    </div>
  );
}