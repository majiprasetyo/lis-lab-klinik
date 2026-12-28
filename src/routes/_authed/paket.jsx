import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { KatalogPaketDialog } from "@/components/master/KatalogPaketDialog";
import { PaketSheet } from "@/components/master/PaketSheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { rupiah } from "@/lib/format";

export const Route = createFileRoute("/_authed/paket")({
  component: PaketPage,
  head: () => ({ meta: [{ title: "Paket Pemeriksaan · LIS Labkes Purwakarta" }] }),
});

function PaketPage() {
  const { user } = useAuth();
  const boleh = canManageMaster(user);
  const [rows, setRows] = useState([]);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [katalogOpen, setKatalogOpen] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [p, t] = await Promise.all([
        daftarAktif("Paket", {}, { sort: "nama", limit: 300 }),
        daftarAktif("Test", {}, { sort: "urutan", limit: 500 }),
      ]);
      setRows(p);
      setTests(t);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const aktif = useMemo(() => rows.filter((r) => r.aktif !== false).length, [rows]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "aktif" && r.aktif === false) return false;
      if (filter === "nonaktif" && r.aktif !== false) return false;
      if (!kata) return true;
      return [r.kode, r.nama, r.bagian, r.kode_elabkesda]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, q]);

  const columns = [
    {
      key: "kode",
      header: "Kode",
      sortable: true,
      width: 130,
      render: (r) => (
        <div className="min-w-0">
          <span className="tnum font-semibold">{r.kode || "—"}</span>
          {r.kode_elabkesda ? (
            <p className="truncate text-[10px] text-muted-foreground">
              e-Labkesda: {r.kode_elabkesda}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "nama",
      header: "Paket",
      sortable: true,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{r.nama || "—"}</p>
          <p className="truncate text-[11px] text-muted-foreground">{r.bagian || "—"}</p>
        </div>
      ),
    },
    {
      key: "test_kode",
      header: "Isi",
      align: "right",
      numeric: true,
      sortValue: (r) => (Array.isArray(r.test_kode) ? r.test_kode.length : 0),
      sortable: true,
      render: (r) => `${Array.isArray(r.test_kode) ? r.test_kode.length : 0} tes`,
    },
    {
      key: "tarif",
      header: "Tarif",
      align: "right",
      numeric: true,
      sortable: true,
      render: (r) =>
        r.tarif === null || r.tarif === undefined || r.tarif === ""
          ? "—"
          : `Rp ${rupiah(r.tarif)}`,
    },
    {
      key: "aktif",
      header: "Status",
      sortValue: (r) => (r.aktif === false ? 0 : 1),
      sortable: true,
      render: (r) =>
        r.aktif === false ? (
          <StatusBadge tone="gray">Nonaktif</StatusBadge>
        ) : (
          <StatusBadge tone="green">Aktif</StatusBadge>
        ),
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
        title="Paket Pemeriksaan"
        description="Kelompok pemeriksaan (mis. paket hematologi lengkap) beserta tarif dan komponennya"
        actions={
          boleh ? (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-[12px]"
                onClick={() => setKatalogOpen(true)}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Pasang katalog MCU
              </Button>
              <Button
                size="sm"
                className="h-8 gap-1.5 text-[12px]"
                onClick={() => {
                  setEditing(null);
                  setSheetOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah paket
              </Button>
            </div>
          ) : null
        }
      />

      <DataTable
        title="Daftar paket"
        meta={`${rows.length} paket · ${aktif} aktif`}
        filters={[
          { key: "all", label: "Semua", count: rows.length },
          { key: "aktif", label: "Aktif", count: aktif },
          { key: "nonaktif", label: "Nonaktif", count: rows.length - aktif },
        ]}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari kode, nama paket…"
        columns={columns}
        rows={tampil}
        loading={loading}
        exportName="paket-pemeriksaan"
        emptyTitle="Belum ada paket pemeriksaan"
        emptyText="Tambahkan paket dari master e-Labkesda beserta pemeriksaan di dalamnya."
      />

      <KatalogPaketDialog open={katalogOpen} onOpenChange={setKatalogOpen} onSaved={muat} />
      <PaketSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        paket={editing}
        tests={tests}
        onSaved={muat}
      />
    </div>
  );
}