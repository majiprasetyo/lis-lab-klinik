import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { DialogInvestigasi } from "@/components/mutu/DialogInvestigasi";
import { daftarAktif } from "@/lib/lab-api";
import { JENIS_INSIDEN, STATUS_INSIDEN, WARNA_GRADING, labelDari } from "@/lib/mutu";
import { formatTanggal } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/insiden")({
  component: InsidenPage,
  head: () => ({ meta: [{ title: "Laporan Insiden · LIS Labkes Purwakarta" }] }),
});

const TONE_STATUS = { dilaporkan: "red", investigasi: "yellow", selesai: "green" };

function InsidenPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [pilih, setPilih] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      setRows(
        await daftarAktif("Incident", {}, { sort: "-tanggal_kejadian", limit: 500 })
      );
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
      return [r.lokasi, r.kronologi, r.akibat, r.hasil_investigasi, r.jenis]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, q]);

  const columns = [
    {
      key: "tanggal_kejadian",
      header: "Tanggal",
      sortable: true,
      width: 100,
      render: (r) => <span className="tnum">{formatTanggal(r.tanggal_kejadian)}</span>,
    },
    {
      key: "jenis",
      header: "Jenis",
      sortable: true,
      width: 110,
      render: (r) => <span className="text-[11px] font-semibold">{labelDari(JENIS_INSIDEN, r.jenis)}</span>,
    },
    {
      key: "lokasi",
      header: "Lokasi & kronologi",
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{r.lokasi || "—"}</p>
          <p className="line-clamp-1 text-[11px] text-muted-foreground">{r.kronologi || "—"}</p>
        </div>
      ),
    },
    {
      key: "grading_risiko",
      header: "Grading",
      sortable: true,
      sortValue: (r) => Number(r.skor) || 0,
      width: 90,
      render: (r) => (
        <span
          className={cn(
            "inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold capitalize",
            WARNA_GRADING[r.grading_risiko] || WARNA_GRADING.biru
          )}
        >
          {r.grading_risiko || "—"} · {r.skor ?? "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      width: 100,
      render: (r) => (
        <StatusBadge tone={TONE_STATUS[r.status] || "gray"}>
          {labelDari(STATUS_INSIDEN, r.status)}
        </StatusBadge>
      ),
    },
    {
      key: "pelapor_email",
      header: "Pelapor",
      render: (r) => (
        <span className="text-[11px] text-muted-foreground">
          {r.anonim ? "Anonim" : r.pelapor_email || "—"}
        </span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Laporan Insiden"
        description="Daftar insiden keselamatan pasien, investigasi, dan tindak lanjutnya (TKK 10.1)"
      />

      <DataTable
        title="Daftar insiden"
        meta={`${rows.length} laporan · ${
          rows.filter((r) => r.status !== "selesai").length
        } belum selesai`}
        filters={[
          { key: "all", label: "Semua", count: rows.length },
          {
            key: "dilaporkan",
            label: "Dilaporkan",
            count: rows.filter((r) => r.status === "dilaporkan").length,
          },
          {
            key: "investigasi",
            label: "Investigasi",
            count: rows.filter((r) => r.status === "investigasi").length,
          },
          {
            key: "selesai",
            label: "Selesai",
            count: rows.filter((r) => r.status === "selesai").length,
          },
        ]}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari lokasi, kronologi, atau hasil investigasi…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowDanger={(r) => r.grading_risiko === "merah" && r.status !== "selesai"}
        onRowClick={(row) => {
          setPilih(row);
          setOpen(true);
        }}
        exportName="laporan-insiden"
        emptyTitle="Belum ada laporan insiden"
        emptyText="Staf dapat mengirim laporan melalui menu Lapor Insiden."
      />

      <DialogInvestigasi
        open={open}
        onOpenChange={setOpen}
        insiden={pilih}
        onSaved={muat}
      />
    </div>
  );
}