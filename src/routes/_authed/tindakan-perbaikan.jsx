import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { FormTindakan } from "@/components/qc/FormTindakan";
import { useAuth } from "@/lib/AuthContext";
import { canInputQc } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal } from "@/lib/format";
import { labelSumber } from "@/lib/qc";

export const Route = createFileRoute("/_authed/tindakan-perbaikan")({
  component: TindakanPage,
  head: () => ({ meta: [{ title: "Tindakan Perbaikan · LIS Labkes Purwakarta" }] }),
});

function TindakanPage() {
  const { user } = useAuth();
  const boleh = canInputQc(user);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await daftarAktif("CorrectiveAction", {}, { sort: "-created_date", limit: 500 }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== "all" && r.status !== filter) return false;
      if (!kata) return true;
      return [r.masalah, r.tindakan, r.analisis_penyebab, r.petugas_email]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, q]);

  const filters = [
    { key: "all", label: "Semua", count: rows.length },
    { key: "terbuka", label: "Terbuka", count: rows.filter((r) => r.status === "terbuka").length },
    { key: "selesai", label: "Selesai", count: rows.filter((r) => r.status === "selesai").length },
  ];

  const columns = [
    {
      key: "tanggal",
      header: "Tanggal",
      sortable: true,
      width: 100,
      render: (r) => <span className="tnum">{formatTanggal(r.tanggal)}</span>,
    },
    {
      key: "sumber",
      header: "Sumber",
      sortable: true,
      width: 90,
      render: (r) => <StatusBadge tone="blue">{labelSumber(r.sumber)}</StatusBadge>,
    },
    {
      key: "masalah",
      header: "Masalah & tindakan",
      render: (r) => (
        <div className="min-w-0">
          <p className="line-clamp-2 font-medium text-foreground">{r.masalah || "—"}</p>
          <p className="line-clamp-1 text-[11px] text-muted-foreground">{r.tindakan || "—"}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      width: 100,
      render: (r) => (
        <StatusBadge tone={r.status === "selesai" ? "green" : "red"}>
          {r.status === "selesai" ? "Selesai" : "Terbuka"}
        </StatusBadge>
      ),
    },
    {
      key: "petugas_email",
      header: "Petugas",
      render: (r) => <span className="text-[11px]">{r.petugas_email || "—"}</span>,
    },
    {
      key: "disetujui_oleh",
      header: "Disetujui",
      render: (r) => <span className="text-[11px]">{r.disetujui_oleh || "—"}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Tindakan Perbaikan"
        description="Tindakan korektif dari QC, PME, keluhan, dan insiden — bukti PM 1.6"
        actions={
          boleh ? (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              onClick={() => {
                setEdit(null);
                setOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah tindakan
            </Button>
          ) : null
        }
      />

      <DataTable
        title="Daftar tindakan perbaikan"
        meta={`${rows.length} catatan · ${rows.filter((r) => r.status === "terbuka").length} terbuka`}
        filters={filters}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari masalah atau tindakan…"
        columns={columns}
        rows={tampil}
        loading={loading}
        onRowClick={(row) => {
          setEdit(row);
          setOpen(true);
        }}
        exportName="tindakan-perbaikan"
        emptyTitle="Belum ada tindakan perbaikan"
        emptyText="Tindakan dibuat otomatis dari QC yang ditolak atau diisi manual di sini."
      />

      <FormTindakan
        open={open}
        onOpenChange={setOpen}
        tindakan={edit}
        onSaved={muat}
        boleh={boleh}
      />
    </div>
  );
}