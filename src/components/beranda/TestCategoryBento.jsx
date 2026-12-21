import { Link } from "@tanstack/react-router";
import { FlaskConical } from "lucide-react";

export function TestCategoryBento({ categories = [], loading }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-primary" />
          <h2 className="text-[13px] font-semibold text-foreground">Pemeriksaan per bagian</h2>
        </div>
        <Link
          to="/master-pemeriksaan"
          className="text-[12px] font-semibold text-primary hover:underline"
        >
          Buka master
        </Link>
      </div>

      <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
        {categories.map((c) => (
          <Link
            key={c.nama}
            to="/master-pemeriksaan"
            search={{ bagian: c.nama }}
            className="group rounded border border-border bg-background p-2.5 transition-colors hover:border-primary/40 hover:bg-accent/40"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {c.nama}
            </p>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="tnum text-2xl font-bold leading-none text-foreground">
                {loading ? "—" : c.total}
              </span>
              <span className="text-[11px] text-muted-foreground">pemeriksaan</span>
            </div>
            {c.belum > 0 ? (
              <p className="mt-1.5 inline-flex rounded bg-yellow-100 px-1.5 py-0.5 text-[11px] font-semibold text-yellow-800">
                {c.belum} rujukan belum ditetapkan
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-muted-foreground">Rujukan lengkap</p>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}