import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input } from "@/components/common/Field";
import { useAuth } from "@/lib/AuthContext";
import { canManagePcare } from "@/lib/roles";
import { tanggalJakarta } from "@/lib/waktu";
import { formatTanggalWaktu } from "@/lib/format";
import { logPcareFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/pcare-log")({
  component: LogPcarePage,
  head: () => ({ meta: [{ title: "Log PCare · LIS Labkes Purwakarta" }] }),
});

function geser(tgl, hari) {
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

function LogPcarePage() {
  const { user, isLoadingAuth } = useAuth();
  const boleh = canManagePcare(user);
  const muatLog = useServerFn(logPcareFn);

  const [from, setFrom] = useState(() => geser(tanggalJakarta(), -6));
  const [to, setTo] = useState(() => tanggalJakarta());
  const [status, setStatus] = useState("all");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  const muat = useCallback(async () => {
    if (!boleh) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const hasil = await muatLog({ data: { from, to, status } });
      setRows(Array.isArray(hasil) ? hasil : []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [boleh, from, to, status, muatLog]);

  useEffect(() => {
    if (isLoadingAuth) return;
    muat();
  }, [isLoadingAuth, muat]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    if (!kata) return rows;
    return rows.filter((r) =>
      [r.endpoint, r.no_kartu, r.kode, r.pesan, r.petugas].some((v) =>
        String(v || "").toLowerCase().includes(kata)
      )
    );
  }, [rows, q]);

  const gagal = useMemo(() => rows.filter((r) => r.status === "gagal").length, [rows]);

  const columns = [
    {
      key: "waktu",
      header: "Waktu",
      sortable: true,
      sortValue: (r) => r.waktu,
      render: (r) => <span className="tnum">{formatTanggalWaktu(r.waktu)}</span>,
    },
    {
      key: "endpoint",
      header: "Endpoint",
      render: (r) => (
        <span className="block max-w-[220px] truncate font-mono text-[11px]">{r.endpoint}</span>
      ),
    },
    {
      key: "no_kartu",
      header: "No. kartu",
      render: (r) => <span className="tnum">{r.no_kartu || "—"}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <StatusBadge tone={r.status === "ok" ? "green" : "red"}>
          {r.status === "ok" ? "OK" : "Gagal"}
        </StatusBadge>
      ),
    },
    {
      key: "kode",
      header: "Kode",
      width: 70,
      render: (r) => <span className="tnum">{r.kode || "—"}</span>,
    },
    {
      key: "pesan",
      header: "Pesan",
      render: (r) => (
        <span className="block max-w-[280px] truncate" title={r.pesan || ""}>
          {r.pesan || "—"}
        </span>
      ),
    },
    {
      key: "durasi_ms",
      header: "Durasi",
      width: 80,
      align: "right",
      numeric: true,
      render: (r) => (r.durasi_ms === null || r.durasi_ms === undefined ? "—" : `${r.durasi_ms} ms`),
    },
    {
      key: "petugas",
      header: "Petugas",
      render: (r) => (
        <span className="block max-w-[160px] truncate text-[11px]">{r.petugas || "—"}</span>
      ),
    },
  ];

  if (isLoadingAuth) {
    return <p className="text-[13px] text-muted-foreground">Memuat…</p>;
  }

  if (!boleh) {
    return (
      <div>
        <PageHeader title="Log PCare" />
        <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Halaman ini hanya untuk admin laboratorium.
        </p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Log PCare"
        description="Riwayat panggilan Bridging PCare — tanpa header, secret, atau respons mentah"
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Dari tanggal" className="w-[140px]">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Sampai" className="w-[140px]">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Status" className="w-[140px]">
          <select
            className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">Semua</option>
            <option value="ok">OK</option>
            <option value="gagal">Gagal</option>
          </select>
        </Field>
        <p className="ml-auto pb-1 text-[11px] text-muted-foreground">
          {rows.length} panggilan
          {gagal ? <span className="ml-1 font-semibold text-red-700">· {gagal} gagal</span> : null}
        </p>
      </div>

      <DataTable
        title="Panggilan PCare"
        meta={`${tampil.length} baris pada rentang tanggal terpilih`}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari endpoint, no. kartu, pesan…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowDanger={(r) => r.status === "gagal"}
        exportName="log-pcare"
        emptyTitle="Belum ada panggilan PCare"
        emptyText="Ubah rentang tanggal atau lakukan cek peserta dari form Pendaftaran."
      />
    </div>
  );
}