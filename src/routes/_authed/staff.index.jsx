import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { MasaBerlakuBadge } from "@/components/common/StatusBadge";
import { StaffSheet } from "@/components/staff/StaffSheet";
import { TombolCariIhsMassal } from "@/components/satusehat/TombolCariIhsMassal";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster, canManageSatusehat } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal, statusMasaBerlaku } from "@/lib/format";

export const Route = createFileRoute("/_authed/staff/")({
  component: StaffPage,
  head: () => ({ meta: [{ title: "Data Staff · LIS Labkes Purwakarta" }] }),
});

function perluPerhatian(s) {
  const a = statusMasaBerlaku(s.str_berlaku).level;
  const b = statusMasaBerlaku(s.sip_berlaku).level;
  return a === "kedaluwarsa" || a === "segera" || b === "kedaluwarsa" || b === "segera";
}

function StaffPage() {
  const { user } = useAuth();
  const boleh = canManageMaster(user);
  const bolehSatusehat = canManageSatusehat(user);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await daftarAktif("Staff", {}, { sort: "nama", limit: 500 }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const perlu = useMemo(() => rows.filter(perluPerhatian).length, [rows]);

  const calonIhs = useMemo(
    () =>
      rows.filter(
        (r) =>
          /^\d{16}$/.test(String(r.nik || "").trim()) &&
          !String(r.ihs_practitioner_id || "").trim()
      ),
    [rows]
  );

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "perlu" && !perluPerhatian(r)) return false;
      if (filter === "aman" && perluPerhatian(r)) return false;
      if (!kata) return true;
      return [r.nama, r.nik, r.nip, r.jabatan, r.profesi, r.no_str, r.no_sip, r.user_email]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, q]);

  const columns = [
    {
      key: "nama",
      header: "Nama",
      sortable: true,
      sortValue: (r) => r.nama,
      render: (r) => (
        <div className="min-w-0">
          <Link
            to="/staff/$staffId"
            params={{ staffId: r.id }}
            className="block truncate font-semibold text-foreground hover:underline"
          >
            {r.nama || "—"}
          </Link>
          <p className="truncate text-[11px] text-muted-foreground">{r.profesi || "—"}</p>
        </div>
      ),
    },
    {
      key: "nik",
      header: "NIK",
      render: (r) => <span className="tnum text-[12px]">{r.nik || "—"}</span>,
    },
    {
      key: "nip",
      header: "NIP",
      render: (r) => <span className="tnum text-[12px]">{r.nip || "—"}</span>,
    },
    {
      key: "lahir",
      header: "Lahir / JK",
      render: (r) => (
        <div className="text-[12px] leading-tight">
          <p className="tnum">{formatTanggal(r.tgl_lahir)}</p>
          <p className="text-[11px] text-muted-foreground">
            {r.jenis_kelamin === "L" ? "Laki-laki" : r.jenis_kelamin === "P" ? "Perempuan" : "—"}
          </p>
        </div>
      ),
    },
    { key: "jabatan", header: "Jabatan", render: (r) => r.jabatan || "—" },
    {
      key: "kepegawaian",
      header: "Kepegawaian",
      render: (r) => (
        <div className="text-[12px] leading-tight">
          <p>{r.status_kepegawaian || "—"}</p>
          <p className="text-[11px] text-muted-foreground">{r.jenis_tenaga || "—"}</p>
        </div>
      ),
    },
    {
      key: "str",
      header: "STR",
      render: (r) => (
        <div className="space-y-0.5">
          <p className="tnum text-[12px]">{r.no_str || "—"}</p>
          <MasaBerlakuBadge tanggal={r.str_berlaku} />
          <p className="text-[11px] leading-tight text-muted-foreground">
            {r.str_status || "—"} · terbit {formatTanggal(r.str_terbit)}
          </p>
        </div>
      ),
    },
    {
      key: "sip",
      header: "SIP",
      render: (r) => (
        <div className="space-y-0.5">
          <p className="tnum text-[12px]">{r.no_sip || "—"}</p>
          <MasaBerlakuBadge tanggal={r.sip_berlaku} />
          <p className="text-[11px] leading-tight text-muted-foreground">
            terbit {formatTanggal(r.sip_terbit)}
          </p>
        </div>
      ),
    },
    { key: "sumber_data", header: "Sumber data", render: (r) => r.sumber_data || "—" },
    { key: "user_email", header: "Email", render: (r) => r.user_email || "—" },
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
        title="Data Staff"
        description="Tenaga kesehatan, STR/SIP, dan kewenangan · klik nama untuk kartu staff"
        actions={
          bolehSatusehat || boleh ? (
            <div className="flex flex-wrap items-center gap-2">
              {bolehSatusehat ? <TombolCariIhsMassal calon={calonIhs} onDone={muat} /> : null}
              {boleh ? (
                <Button
                  size="sm"
                  className="h-8 gap-1.5 text-[12px]"
                  onClick={() => {
                    setEditing(null);
                    setSheetOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah staff
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />

      <DataTable
        title="Daftar staff"
        meta={`${rows.length} staf terdaftar · ${perlu} perlu perhatian`}
        filters={[
          { key: "all", label: "Semua", count: rows.length },
          { key: "perlu", label: "Perlu perhatian", count: perlu },
          { key: "aman", label: "STR/SIP berlaku", count: rows.length - perlu },
        ]}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari nama, STR, SIP…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowWarning={perluPerhatian}
        exportName="data-staff"
        emptyTitle="Belum ada data staff"
        emptyText="Tambahkan tenaga kesehatan beserta nomor dan masa berlaku STR/SIP."
      />

      <StaffSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        staff={editing}
        onSaved={muat}
      />
    </div>
  );
}