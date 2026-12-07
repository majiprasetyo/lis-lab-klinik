import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { Button } from "@/components/ui/button";
import { FormReview } from "@/components/mutu/FormReview";
import { daftarAktif } from "@/lib/lab-api";
import { useAuth } from "@/lib/AuthContext";
import { canLihatInsiden } from "@/lib/roles";
import { formatTanggal } from "@/lib/format";

export const Route = createFileRoute("/_authed/tinjauan-manajemen")({
  component: TinjauanPage,
  head: () => ({ meta: [{ title: "Tinjauan Manajemen · LIS Labkes Purwakarta" }] }),
});

function TinjauanPage() {
  const { user } = useAuth();
  const boleh = canLihatInsiden(user);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await daftarAktif("ManagementReview", {}, { sort: "-tanggal", limit: 200 }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    if (!kata) return rows;
    return rows.filter((r) =>
      [r.peserta, r.keputusan, r.rencana_tindak_lanjut, r.periode, r.dipimpin_oleh]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata))
    );
  }, [rows, q]);

  const columns = [
    {
      key: "tanggal",
      header: "Tanggal",
      sortable: true,
      width: 100,
      render: (r) => <span className="tnum">{formatTanggal(r.tanggal)}</span>,
    },
    {
      key: "periode",
      header: "Periode data",
      sortable: true,
      width: 110,
      render: (r) => <span className="tnum text-[11px]">{r.periode || "—"}</span>,
    },
    {
      key: "dipimpin_oleh",
      header: "Dipimpin / peserta",
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate text-[12px] font-medium text-foreground">
            {r.dipimpin_oleh || "—"}
          </p>
          <p className="line-clamp-1 text-[11px] text-muted-foreground">{r.peserta || "—"}</p>
        </div>
      ),
    },
    {
      key: "keputusan",
      header: "Keputusan & tindak lanjut",
      render: (r) => (
        <div className="min-w-0">
          <p className="line-clamp-2 text-[11px] text-foreground">{r.keputusan || "—"}</p>
          <p className="line-clamp-1 text-[11px] text-muted-foreground">
            {r.rencana_tindak_lanjut || "—"}
          </p>
        </div>
      ),
    },
    {
      key: "agenda",
      header: "Agenda",
      width: 90,
      render: (r) => (
        <span className="text-[11px] text-muted-foreground">
          {(r.agenda || []).length} topik
        </span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Tinjauan Manajemen"
        description="Rapat tinjauan mutu berkala beserta keputusan dan tindak lanjutnya (TKK 9)"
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
              Tinjauan baru
            </Button>
          ) : null
        }
      />

      <DataTable
        title="Riwayat tinjauan manajemen"
        meta={`${rows.length} rapat tercatat`}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari peserta, keputusan, atau periode…"
        columns={columns}
        rows={tampil}
        loading={loading}
        onRowClick={(row) => {
          if (!boleh) return;
          setEdit(row);
          setOpen(true);
        }}
        exportName="tinjauan-manajemen"
        emptyTitle="Belum ada tinjauan manajemen"
        emptyText="Susun ringkasan data periode lalu tetapkan keputusan rapat pada satu halaman."
      />

      <FormReview open={open} onOpenChange={setOpen} review={edit} onSaved={muat} />
    </div>
  );
}