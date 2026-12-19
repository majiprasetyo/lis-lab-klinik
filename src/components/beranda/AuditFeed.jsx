import { Link } from "@tanstack/react-router";
import { ScrollText } from "lucide-react";
import { formatTanggalWaktu } from "@/lib/format";

const AKSI_TONE = {
  create: "bg-emerald-50 text-emerald-700 border-emerald-200",
  update: "bg-sky-50 text-sky-700 border-sky-200",
  delete: "bg-red-50 text-red-700 border-red-200",
};

const AKSI_LABEL = { create: "Tambah", update: "Ubah", delete: "Hapus" };

export function AuditFeed({ entries = [], canView, loading }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <ScrollText className="h-4 w-4 text-primary" />
          <h2 className="text-[13px] font-semibold text-foreground">Aktivitas terbaru</h2>
        </div>
        {canView ? (
          <Link to="/audit-log" className="text-[12px] font-semibold text-primary hover:underline">
            Log audit
          </Link>
        ) : null}
      </div>

      {loading ? (
        <div className="space-y-2 p-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded bg-muted" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="px-3 py-8 text-center">
          <p className="text-[13px] font-medium text-foreground">Belum ada aktivitas tercatat</p>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Setiap perubahan data master dan transaksi akan muncul di sini.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {entries.map((e) => (
            <li key={e.id} className="px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[12px] font-semibold text-foreground">
                  {e.tabel}
                </span>
                <span
                  className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    AKSI_TONE[e.aksi] || "bg-muted text-muted-foreground border-border"
                  }`}
                >
                  {AKSI_LABEL[e.aksi] || e.aksi}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{e.user_email}</p>
              <p className="tnum text-[11px] text-muted-foreground">
                {formatTanggalWaktu(e.waktu)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}