import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { RejectionReasonSheet } from "@/components/rejection/RejectionReasonSheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";

export const Route = createFileRoute("/_authed/alasan-penolakan")({
  component: AlasanPage,
  head: () => ({ meta: [{ title: "Alasan Penolakan · LIS Labkes Purwakarta" }] }),
});

function AlasanPage() {
  const { user } = useAuth();
  const boleh = canManageMaster(user);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await daftarAktif("RejectionReason", {}, { sort: "urutan", limit: 200 }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const aktif = useMemo(() => rows.filter((r) => r.aktif).length, [rows]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "aktif" && !r.aktif) return false;
      if (filter === "nonaktif" && r.aktif) return false;
      if (!kata) return true;
      return [r.nama, r.keterangan]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, q]);

  const columns = [
    {
      key: "urutan",
      header: "No",
      width: 56,
      align: "right",
      numeric: true,
      sortable: true,
      render: (r) => r.urutan ?? "—",
    },
    {
      key: "nama",
      header: "Alasan",
      sortable: true,
      render: (r) => <span className="font-medium text-foreground">{r.nama}</span>,
    },
    {
      key: "keterangan",
      header: "Keterangan",
      render: (r) => (
        <span className="text-[12px] text-muted-foreground">{r.keterangan || "—"}</span>
      ),
    },
    {
      key: "aktif",
      header: "Status",
      sortValue: (r) => (r.aktif ? 1 : 0),
      sortable: true,
      render: (r) =>
        r.aktif ? <StatusBadge tone="green">Aktif</StatusBadge> : <StatusBadge tone="gray">Nonaktif</StatusBadge>,
    },
  ];

  if (boleh) {
    columns.push({
      key: "aksi",
      header: "",
      width: 64,
      render: (r) => (
        <button
          type="button"
          className="rounded border border-border px-2 py-1 text-[11px] font-semibold hover:bg-muted"
          onClick={() => {
            setEditing(r);
            setSheetOpen(true);
          }}
        >
          Ubah
        </button>
      ),
    });
  }

  return (
    <div>
      <PageHeader
        title="Alasan Penolakan Spesimen"
        description="Daftar alasan baku penolakan spesimen sesuai standar akreditasi"
        actions={
          boleh ? (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              onClick={() => {
                setEditing(null);
                setSheetOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah alasan
            </Button>
          ) : null
        }
      />

      <DataTable
        title="Daftar alasan penolakan"
        meta={`${rows.length} alasan · ${aktif} aktif`}
        filters={[
          { key: "all", label: "Semua", count: rows.length },
          { key: "aktif", label: "Aktif", count: aktif },
          { key: "nonaktif", label: "Nonaktif", count: rows.length - aktif },
        ]}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari alasan…"
        columns={columns}
        rows={tampil}
        loading={loading}
        exportName="alasan-penolakan"
        emptyTitle="Belum ada alasan penolakan"
        emptyText="Tambahkan alasan baku penolakan spesimen."
      />

      <RejectionReasonSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        data={editing}
        onSaved={muat}
      />
    </div>
  );
}