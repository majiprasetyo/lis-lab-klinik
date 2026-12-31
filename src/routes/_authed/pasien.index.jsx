import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { alamatTinggal } from "@/lib/domisili";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { PatientSheet } from "@/components/pasien/PatientSheet";
import { ImporRiwayatDialog } from "@/components/pasien/ImporRiwayatDialog";
import { KontakBroadcastDialog } from "@/components/pasien/KontakBroadcastDialog";
import { SeragamkanDialog } from "@/components/pasien/SeragamkanDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { canRegister, isAdmin } from "@/lib/roles";
import { cariPasienFn } from "@/lib/server-fns";
import { formatTanggal } from "@/lib/format";
import { usiaTeks } from "@/lib/waktu";
import { labelJk, namaBersapaan } from "@/lib/pasien";

export const Route = createFileRoute("/_authed/pasien/")({
  component: PasienPage,
  head: () => ({ meta: [{ title: "Data Pasien · LIS Labkes Purwakarta" }] }),
});

function PasienPage() {
  const { user } = useAuth();
  const boleh = canRegister(user);
  const navigate = useNavigate();
  const cariServer = useServerFn(cariPasienFn);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState(false);

  const muat = useCallback(
    async (kata = q) => {
      setLoading(true);
      try {
        const res = await cariServer({
          data: { q: String(kata || "").trim(), limit: 200, ringkas: true },
        });
        setRows(res?.items || []);
        setTotal(res?.total ?? (res?.items?.length || 0));
      } finally {
        setLoading(false);
      }
    },
    [cariServer, q]
  );

  useEffect(() => {
    let batal = false;
    const t = setTimeout(
      async () => {
        setLoading(true);
        try {
          const res = await cariServer({ data: { q: q.trim(), limit: 200, ringkas: true } });
          if (batal) return;
          setRows(res?.items || []);
          setTotal(res?.total ?? (res?.items?.length || 0));
        } finally {
          if (!batal) setLoading(false);
        }
      },
      q.trim() ? 220 : 0
    );
    return () => {
      batal = true;
      clearTimeout(t);
    };
  }, [cariServer, q]);

  const columns = [
    {
      key: "no_rm",
      header: "No. RM",
      sortable: true,
      sortValue: (r) => r.no_rm,
      render: (r) => <span className="tnum font-semibold">{r.no_rm || "—"}</span>,
    },
    {
      key: "nama",
      header: "Pasien",
      sortable: true,
      sortValue: (r) => r.nama,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{namaBersapaan(r)}</p>
          <p className="tnum truncate text-[11px] text-muted-foreground">NIK {r.nik || "—"}</p>
        </div>
      ),
    },
    {
      key: "tgl_lahir",
      header: "Lahir / usia",
      sortable: true,
      sortValue: (r) => r.tgl_lahir,
      render: (r) => (
        <div>
          <p className="tnum">{formatTanggal(r.tgl_lahir)}</p>
          <p className="text-[11px] text-muted-foreground">{usiaTeks(r.tgl_lahir)}</p>
        </div>
      ),
    },
    {
      key: "jenis_kelamin",
      header: "JK",
      width: 70,
      render: (r) => labelJk(r.jenis_kelamin),
    },
    {
      key: "no_hp",
      header: "No. HP",
      render: (r) => <span className="tnum">{r.no_hp || "—"}</span>,
    },
    {
      key: "alamat",
      header: "Alamat",
      render: (r) => (
        <span className="block max-w-[260px] truncate">{alamatTinggal(r) || "—"}</span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Data Pasien"
        description="Rekam medis pasien laboratorium · nomor RM dibuat otomatis"
        actions={
          boleh || isAdmin(user) ? (
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin(user) ? <KontakBroadcastDialog /> : null}
              {isAdmin(user) ? <ImporRiwayatDialog onDone={() => muat()} /> : null}
              {isAdmin(user) ? <SeragamkanDialog onDone={muat} /> : null}
              {boleh ? (
                <Button
                  size="sm"
                  className="h-8 gap-1.5 text-[12px]"
                  onClick={() => setSheet(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah pasien
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />

      <DataTable
        title="Daftar pasien"
        meta={
          q.trim()
            ? `${rows.length} cocok dari ${total} pasien terdaftar`
            : total > rows.length
              ? `Menampilkan ${rows.length} dari ${total} pasien · gunakan kotak cari untuk seluruh data`
              : `${total} pasien terdaftar`
        }
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari nama, NIK, no. RM, no. HP…"
        columns={columns}
        rows={rows}
        loading={loading}
        onRowClick={(r) => navigate({ to: "/pasien/$patientId", params: { patientId: r.id } })}
        exportName="data-pasien"
        emptyTitle={q.trim() ? "Pasien tidak ditemukan" : "Belum ada pasien"}
        emptyText={
          q.trim()
            ? `Tidak ada pasien yang cocok dengan "${q.trim()}".`
            : "Daftarkan pasien melalui pendaftaran atau tombol tambah pasien."
        }
      />

      <PatientSheet
        open={sheet}
        onOpenChange={setSheet}
        patient={null}
        onSaved={() => muat()}
        onPick={(p) => navigate({ to: "/pasien/$patientId", params: { patientId: p.id } })}
      />
    </div>
  );
}
