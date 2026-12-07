import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Lock } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useAuth } from "@/lib/AuthContext";
import { canManageSatusehat } from "@/lib/roles";
import { daftarSemua } from "@/lib/lab-api";
import { formatTanggalWaktu } from "@/lib/format";

export const Route = createFileRoute("/_authed/satusehat-log")({
  component: LogSatusehatPage,
  head: () => ({ meta: [{ title: "Log SATUSEHAT · LIS Labkes Purwakarta" }] }),
});

function LogSatusehatPage() {
  const { user, isLoadingAuth } = useAuth();
  const boleh = canManageSatusehat(user);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await daftarSemua("SatusehatLog", {}, { sort: "-waktu", limit: 300 }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isLoadingAuth) return;
    if (!boleh) {
      setLoading(false);
      return;
    }
    muat();
  }, [isLoadingAuth, boleh, muat]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== "all" && r.aksi !== filter) return false;
      if (status !== "all" && r.status !== status) return false;
      if (!kata) return true;
      return [r.no_lab, r.resource, r.resource_id_satusehat, r.pesan_error, r.petugas_email]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, status, q]);

  const columns = [
    {
      key: "waktu",
      header: "Waktu",
      sortable: true,
      sortValue: (r) => r.waktu,
      render: (r) => <span className="tnum text-[12px]">{formatTanggalWaktu(r.waktu)}</span>,
    },
    {
      key: "lingkungan",
      header: "Lingkungan",
      render: (r) => (
        <StatusBadge tone={r.lingkungan === "production" ? "purple" : "blue"}>
          {r.lingkungan === "production" ? "Production" : "Sandbox"}
        </StatusBadge>
      ),
    },
    {
      key: "no_lab",
      header: "No. Lab",
      render: (r) => <span className="tnum text-[12px]">{r.no_lab || "—"}</span>,
    },
    { key: "resource", header: "Resource", render: (r) => r.resource || "—" },
    { key: "aksi", header: "Aksi", render: (r) => r.aksi || "—" },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <StatusBadge tone={r.status === "berhasil" ? "green" : "red"}>{r.status || "—"}</StatusBadge>
      ),
    },
    {
      key: "http_status",
      header: "HTTP",
      width: 64,
      render: (r) => (r.http_status ? <span className="tnum">{r.http_status}</span> : "—"),
    },
    { key: "no_lab", header: "No. lab", render: (r) => r.no_lab || "—" },
    {
      key: "resource_id_satusehat",
      header: "ID SATUSEHAT",
      render: (r) => (
        <span className="tnum block max-w-[180px] truncate" title={r.resource_id_satusehat || ""}>
          {r.resource_id_satusehat || "—"}
        </span>
      ),
    },
    {
      key: "pesan_error",
      header: "Pesan",
      render: (r) => (
        <span
          className="block max-w-[280px] truncate text-[12px]"
          title={r.pesan_error || ""}
        >
          {r.pesan_error || "—"}
        </span>
      ),
    },
    { key: "petugas_email", header: "Petugas", render: (r) => r.petugas_email || "—" },
  ];

  if (isLoadingAuth) {
    return <p className="text-[13px] text-muted-foreground">Memuat…</p>;
  }

  if (!boleh) {
    return (
      <div>
        <PageHeader title="Log SATUSEHAT" />
        <Panel title="Akses terbatas">
          <div className="flex items-start gap-2 text-[12px] text-muted-foreground">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Halaman ini hanya dapat dibuka oleh peran admin.</p>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-2">
        <Link
          to="/satusehat"
          className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:underline"
        >
          <ArrowLeft className="h-3 w-3" />
          Integrasi SATUSEHAT
        </Link>
      </div>

      <PageHeader
        title="Log SATUSEHAT"
        description="Jejak cek koneksi, pencarian ID IHS, dan pengiriman — tanpa token atau secret"
      />

      <DataTable
        title="Riwayat aktivitas"
        meta={`${tampil.length} dari ${rows.length} baris`}
        filters={[
          { key: "all", label: "Semua aksi", count: rows.length },
          { key: "cek", label: "Cek", count: rows.filter((r) => r.aksi === "cek").length },
          { key: "cari", label: "Cari", count: rows.filter((r) => r.aksi === "cari").length },
          { key: "kirim", label: "Kirim", count: rows.filter((r) => r.aksi === "kirim").length },
        ]}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari no. lab, resource, pesan…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowDanger={(r) => r.status === "gagal"}
        exportName="log-satusehat"
        emptyTitle="Belum ada aktivitas SATUSEHAT"
        emptyText="Aktivitas cek koneksi dan pencarian ID IHS akan tercatat di sini."
        actions={
          <select
            className="h-8 rounded border border-input bg-white px-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-primary/40"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">Semua status</option>
            <option value="berhasil">Berhasil</option>
            <option value="gagal">Gagal</option>
          </select>
        }
      />
    </div>
  );
}