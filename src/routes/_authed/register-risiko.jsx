import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, X } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { MatriksRisiko } from "@/components/mutu/MatriksRisiko";
import { FormRisiko } from "@/components/mutu/FormRisiko";
import { daftarAktif } from "@/lib/lab-api";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster } from "@/lib/roles";
import { PROSES_RISIKO, STATUS_RISIKO, WARNA_TINGKAT, labelDari } from "@/lib/mutu";
import { formatTanggal, sisaHari } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/register-risiko")({
  component: RegisterRisikoPage,
  head: () => ({ meta: [{ title: "Register Risiko · LIS Labkes Purwakarta" }] }),
});

const TONE_STATUS = { terbuka: "red", dalam_proses: "yellow", terpantau: "blue", ditutup: "green" };

function RegisterRisikoPage() {
  const { user } = useAuth();
  const boleh = canManageMaster(user);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState({ dampak: null, kemungkinan: null });
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await daftarAktif("Risk", {}, { sort: "-skor", limit: 500 }));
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
      if (sel.dampak && Number(r.dampak) !== sel.dampak) return false;
      if (sel.kemungkinan && Number(r.kemungkinan) !== sel.kemungkinan) return false;
      if (!kata) return true;
      return [r.risiko, r.penyebab, r.pemilik_risiko, r.pengendalian_saat_ini]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, q, sel]);

  const tinggi = rows.filter((r) => ["tinggi", "ekstrem"].includes(r.tingkat)).length;

  const columns = [
    {
      key: "proses",
      header: "Proses",
      sortable: true,
      width: 110,
      render: (r) => (
        <span className="text-[11px] font-semibold">{labelDari(PROSES_RISIKO, r.proses)}</span>
      ),
    },
    {
      key: "risiko",
      header: "Risiko & penyebab",
      render: (r) => (
        <div className="min-w-0">
          <p className="line-clamp-2 font-medium text-foreground">{r.risiko || "—"}</p>
          <p className="line-clamp-1 text-[11px] text-muted-foreground">{r.penyebab || "—"}</p>
        </div>
      ),
    },
    {
      key: "skor",
      header: "D × K",
      sortable: true,
      width: 80,
      render: (r) => (
        <span className="tnum text-[11px] text-muted-foreground">
          {r.dampak} × {r.kemungkinan} = <strong className="text-foreground">{r.skor}</strong>
        </span>
      ),
    },
    {
      key: "tingkat",
      header: "Tingkat",
      sortable: true,
      width: 100,
      render: (r) => (
        <span
          className={cn(
            "inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold capitalize",
            WARNA_TINGKAT[r.tingkat] || WARNA_TINGKAT.rendah
          )}
        >
          {r.tingkat || "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      width: 110,
      render: (r) => (
        <StatusBadge tone={TONE_STATUS[r.status] || "gray"}>
          {labelDari(STATUS_RISIKO, r.status)}
        </StatusBadge>
      ),
    },
    {
      key: "pemilik_risiko",
      header: "Pemilik & tenggat",
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate text-[11px]">{r.pemilik_risiko || "—"}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {r.tenggat ? formatTanggal(r.tenggat) : "Tanpa tenggat"}
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Register Risiko"
        description="Identifikasi dan pengendalian risiko pra-analitik, analitik, pasca-analitik, K3, dan fasilitas (TKK 8)"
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
              Tambah risiko
            </Button>
          ) : null
        }
      />

      <Panel
        title="Matriks risiko 5 × 5"
        description={`${rows.length} risiko terdaftar · ${tinggi} berisiko tinggi/ekstrem`}
        actions={
          sel.dampak ? (
            <button
              type="button"
              onClick={() => setSel({ dampak: null, kemungkinan: null })}
              className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
            >
              <X className="h-3 w-3" />
              Dampak {sel.dampak} × kemungkinan {sel.kemungkinan}
            </button>
          ) : (
            <span className="text-[11px] text-muted-foreground">Klik sel untuk menyaring</span>
          )
        }
      >
        <MatriksRisiko
          risiko={rows}
          dipilih={sel}
          onPilih={(d, k) =>
            setSel((s) =>
              s.dampak === d && s.kemungkinan === k ? { dampak: null, kemungkinan: null } : { dampak: d, kemungkinan: k }
            )
          }
        />
      </Panel>

      <DataTable
        title="Daftar risiko"
        meta={`${tampil.length} risiko ditampilkan`}
        filters={[
          { key: "all", label: "Semua", count: rows.length },
          {
            key: "terbuka",
            label: "Terbuka",
            count: rows.filter((r) => r.status === "terbuka").length,
          },
          {
            key: "dalam_proses",
            label: "Dalam proses",
            count: rows.filter((r) => r.status === "dalam_proses").length,
          },
          {
            key: "ditutup",
            label: "Ditutup",
            count: rows.filter((r) => r.status === "ditutup").length,
          },
        ]}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari risiko, penyebab, atau pemilik…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowDanger={(r) => r.tingkat === "ekstrem" && r.status !== "ditutup"}
        rowWarning={(r) =>
          r.tingkat === "tinggi" ||
          (r.tenggat && r.status !== "ditutup" && (sisaHari(r.tenggat) ?? 1) < 0)
        }
        onRowClick={(row) => {
          setEdit(row);
          setOpen(true);
        }}
        exportName="register-risiko"
        emptyTitle="Belum ada risiko terdaftar"
        emptyText="Tambahkan risiko yang teridentifikasi pada setiap tahap pelayanan laboratorium."
      />

      <FormRisiko
        open={open}
        onOpenChange={setOpen}
        risiko={edit}
        awal={sel.dampak ? { dampak: sel.dampak, kemungkinan: sel.kemungkinan } : null}
        onSaved={muat}
      />
    </div>
  );
}