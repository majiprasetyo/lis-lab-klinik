import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { FormDokumen } from "@/components/mutu/FormDokumen";
import { daftarAktif } from "@/lib/lab-api";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster } from "@/lib/roles";
import { JENIS_DOKUMEN, STATUS_DOKUMEN, TONE_DOKUMEN, labelDari } from "@/lib/mutu";
import { formatTanggal, sisaHari } from "@/lib/format";

export const Route = createFileRoute("/_authed/dokumen")({
  component: DokumenPage,
  head: () => ({ meta: [{ title: "Dokumen Mutu · LIS Labkes Purwakarta" }] }),
});

function DokumenPage() {
  const { user } = useAuth();
  const boleh = canManageMaster(user);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      // Staf hanya melihat dokumen berstatus berlaku; petugas mutu melihat semua.
      const query = boleh ? {} : { status: "berlaku" };
      setRows(
        await daftarAktif("ControlledDocument", query, { sort: "nomor_dokumen", limit: 500 })
      );
    } finally {
      setLoading(false);
    }
  }, [boleh]);

  useEffect(() => {
    muat();
  }, [muat]);

  const perluReview = useMemo(
    () =>
      rows.filter((r) => {
        if (r.status !== "berlaku") return false;
        const sisa = sisaHari(r.tanggal_review_berikut);
        return sisa !== null && sisa <= 30;
      }).length,
    [rows]
  );

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "review") {
        const sisa = sisaHari(r.tanggal_review_berikut);
        if (!(r.status === "berlaku" && sisa !== null && sisa <= 30)) return false;
      } else if (filter !== "all" && r.status !== filter) {
        return false;
      }
      if (!kata) return true;
      return [r.judul, r.nomor_dokumen, r.unit, r.disahkan_oleh]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, q]);

  const columns = [
    {
      key: "judul",
      header: "Dokumen",
      sortable: true,
      render: (r) => (
        <div className="min-w-0">
          <Link
            to="/dokumen/$documentId"
            params={{ documentId: r.id }}
            className="block truncate font-semibold text-foreground hover:underline"
          >
            {r.judul}
          </Link>
          <p className="truncate text-[11px] text-muted-foreground">
            {r.nomor_dokumen} · rev {r.revisi_ke || "00"}
          </p>
        </div>
      ),
    },
    {
      key: "jenis",
      header: "Jenis",
      sortable: true,
      width: 100,
      render: (r) => (
        <span className="text-[11px] font-semibold">{labelDari(JENIS_DOKUMEN, r.jenis)}</span>
      ),
    },
    {
      key: "unit",
      header: "Unit",
      width: 110,
      render: (r) => <span className="text-[11px]">{r.unit || "—"}</span>,
    },
    {
      key: "tanggal_berlaku",
      header: "Berlaku",
      sortable: true,
      width: 100,
      render: (r) => <span className="tnum text-[11px]">{formatTanggal(r.tanggal_berlaku)}</span>,
    },
    {
      key: "tanggal_review_berikut",
      header: "Review berikut",
      sortable: true,
      width: 130,
      render: (r) => {
        const sisa = sisaHari(r.tanggal_review_berikut);
        const lewat = sisa !== null && sisa < 0;
        const dekat = sisa !== null && sisa <= 30;
        return (
          <div className="space-y-0.5">
            <p className="tnum text-[11px]">{formatTanggal(r.tanggal_review_berikut)}</p>
            {sisa === null ? null : (
              <span
                className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                  lewat
                    ? "border-red-200 bg-red-100 text-red-700"
                    : dekat
                      ? "border-yellow-300 bg-yellow-100 text-yellow-800"
                      : "border-slate-200 bg-slate-100 text-slate-600"
                }`}
              >
                {lewat ? `Lewat ${Math.abs(sisa)} hari` : `${sisa} hari lagi`}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      width: 100,
      render: (r) => (
        <StatusBadge tone={TONE_DOKUMEN[r.status] || "gray"}>
          {labelDari(STATUS_DOKUMEN, r.status)}
        </StatusBadge>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Dokumen Mutu"
        description="Kebijakan, pedoman, panduan, SPO, dan formulir terkendali (MI 1)"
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
              Tambah dokumen
            </Button>
          ) : null
        }
      />

      <DataTable
        title="Daftar dokumen terkendali"
        meta={
          boleh
            ? `${rows.length} dokumen · ${perluReview} perlu review ≤ 30 hari`
            : `${rows.length} dokumen berlaku`
        }
        filters={
          boleh
            ? [
                { key: "all", label: "Semua", count: rows.length },
                {
                  key: "berlaku",
                  label: "Berlaku",
                  count: rows.filter((r) => r.status === "berlaku").length,
                },
                {
                  key: "draf",
                  label: "Draf",
                  count: rows.filter((r) => r.status === "draf").length,
                },
                { key: "review", label: "Perlu review", count: perluReview },
              ]
            : [{ key: "all", label: "Berlaku", count: rows.length }]
        }
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari judul atau nomor dokumen…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowWarning={(r) => {
          const sisa = sisaHari(r.tanggal_review_berikut);
          return r.status === "berlaku" && sisa !== null && sisa >= 0 && sisa <= 30;
        }}
        rowDanger={(r) => {
          const sisa = sisaHari(r.tanggal_review_berikut);
          return r.status === "berlaku" && sisa !== null && sisa < 0;
        }}
        onRowClick={(row) => {
          if (!boleh) return;
          setEdit(row);
          setOpen(true);
        }}
        exportName="dokumen-terkendali"
        emptyTitle="Belum ada dokumen"
        emptyText="Unggah dokumen terkendali agar seluruh staf membaca versi yang berlaku."
      />

      <FormDokumen open={open} onOpenChange={setOpen} dokumen={edit} onSaved={muat} />
    </div>
  );
}