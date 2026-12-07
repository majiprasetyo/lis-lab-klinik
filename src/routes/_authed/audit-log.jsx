import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Select } from "@/components/common/Field";
import { AuditDetailDialog } from "@/components/audit/AuditDetailDialog";
import { useAuth } from "@/lib/AuthContext";
import { canViewAudit } from "@/lib/roles";
import { formatTanggalWaktu } from "@/lib/format";
import { base44 } from "@/api/base44Client";

export const Route = createFileRoute("/_authed/audit-log")({
  component: AuditPage,
  head: () => ({ meta: [{ title: "Log Audit · LIS Labkes Purwakarta" }] }),
});

const TABEL = [
  "Staff",
  "Test",
  "ReferenceRange",
  "CriticalValue",
  "RejectionReason",
  "User",
];

const AKSI_TONE = { create: "green", update: "yellow", delete: "red" };
const AKSI_LABEL = { create: "Tambah", update: "Ubah", delete: "Hapus" };

function AuditPage() {
  const { user } = useAuth();
  const boleh = canViewAudit(user);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tabelFilter, setTabelFilter] = useState("semua");
  const [pengguna, setPengguna] = useState("");
  const [dari, setDari] = useState("");
  const [sampai, setSampai] = useState("");
  const [dipilih, setDipilih] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const q = {};
      if (tabelFilter !== "semua") q.tabel = tabelFilter;
      const waktu = {};
      if (dari) waktu.$gte = `${dari}T00:00:00`;
      if (sampai) waktu.$lte = `${sampai}T23:59:59`;
      if (Object.keys(waktu).length) q.waktu = waktu;

      const res = await base44.entities.AuditLog.filter(q, { sort: "-waktu", limit: 300 });
      setRows(Array.isArray(res) ? res : res?.items || []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [tabelFilter, dari, sampai]);

  useEffect(() => {
    if (boleh) muat();
    else setLoading(false);
  }, [boleh, muat]);

  const tampil = useMemo(() => {
    const kata = pengguna.trim().toLowerCase();
    if (!kata) return rows;
    return rows.filter((r) => String(r.user_email || "").toLowerCase().includes(kata));
  }, [rows, pengguna]);

  const columns = [
    {
      key: "waktu",
      header: "Waktu",
      sortable: true,
      sortValue: (r) => r.waktu || "",
      render: (r) => <span className="tnum whitespace-nowrap">{formatTanggalWaktu(r.waktu)}</span>,
    },
    {
      key: "tabel",
      header: "Tabel",
      sortable: true,
      render: (r) => <span className="font-medium">{r.tabel || "—"}</span>,
    },
    {
      key: "aksi",
      header: "Aksi",
      sortable: true,
      render: (r) => (
        <StatusBadge tone={AKSI_TONE[r.aksi] || "gray"}>{AKSI_LABEL[r.aksi] || r.aksi}</StatusBadge>
      ),
    },
    {
      key: "user_email",
      header: "Pengguna",
      sortable: true,
      render: (r) => <span className="text-[12px]">{r.user_email || "—"}</span>,
    },
    {
      key: "record_id",
      header: "Record",
      render: (r) => (
        <span className="tnum text-[11px] text-muted-foreground">
          {r.record_id ? String(r.record_id).slice(0, 8) : "—"}
        </span>
      ),
    },
    {
      key: "detail",
      header: "",
      width: 70,
      render: (r) => (
        <button
          type="button"
          className="rounded border border-border px-2 py-1 text-[11px] font-semibold hover:bg-muted"
          onClick={() => setDipilih(r)}
        >
          Detail
        </button>
      ),
    },
  ];

  if (!boleh) {
    return (
      <div>
        <PageHeader title="Log Audit" description="Khusus admin dan mutu" />
        <div className="flex items-start gap-2 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[13px] text-yellow-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          Halaman log audit hanya dapat dibuka oleh admin dan petugas mutu.
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Log Audit"
        description="Jejak setiap penambahan, perubahan, dan penghapusan data"
      />

      <div className="mb-3 grid gap-2 rounded border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Tabel">
          <Select value={tabelFilter} onChange={(e) => setTabelFilter(e.target.value)}>
            <option value="semua">Semua tabel</option>
            {TABEL.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Pengguna">
          <Input
            value={pengguna}
            onChange={(e) => setPengguna(e.target.value)}
            placeholder="Cari email…"
          />
        </Field>
        <Field label="Dari tanggal">
          <Input type="date" value={dari} onChange={(e) => setDari(e.target.value)} />
        </Field>
        <Field label="Sampai tanggal">
          <Input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} />
        </Field>
      </div>

      <DataTable
        title="Riwayat audit"
        meta={`${tampil.length} entri ditampilkan`}
        columns={columns}
        rows={tampil}
        loading={loading}
        exportName="log-audit"
        exportColumns={[
          { label: "Waktu", value: (r) => formatTanggalWaktu(r.waktu) },
          { label: "Tabel", value: (r) => r.tabel || "" },
          { label: "Aksi", value: (r) => r.aksi || "" },
          { label: "Pengguna", value: (r) => r.user_email || "" },
          { label: "Record", value: (r) => r.record_id || "" },
        ]}
        emptyTitle="Belum ada entri log audit"
        emptyText="Setiap perubahan data master dan transaksi akan tercatat otomatis di sini."
      />

      <AuditDetailDialog
        log={dipilih}
        open={!!dipilih}
        onOpenChange={(v) => {
          if (!v) setDipilih(null);
        }}
      />
    </div>
  );
}