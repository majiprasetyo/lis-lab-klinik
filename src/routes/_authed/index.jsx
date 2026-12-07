import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { StrSipAlert } from "@/components/beranda/StrSipAlert";
import { InstrumentAlert } from "@/components/beranda/InstrumentAlert";
import { TestCategoryBento } from "@/components/beranda/TestCategoryBento";
import { AuditFeed } from "@/components/beranda/AuditFeed";
import { useBerandaData } from "@/hooks/useBerandaData";
import { canViewAudit } from "@/lib/roles";

export const Route = createFileRoute("/_authed/")({
  component: BerandaPage,
  head: () => ({ meta: [{ title: "Beranda · LIS Labkes Purwakarta" }] }),
});

function Kpi({ label, value, hint, tone = "text-foreground" }) {
  return (
    <div className="rounded border border-border bg-card px-3 py-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className={`tnum mt-1 text-2xl font-bold leading-none ${tone}`}>{value}</p>
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function BerandaPage() {
  const { user } = useAuth();
  const { loading, categories, warnings, alatPerhatian, audit, totals } = useBerandaData();

  return (
    <div>
      <PageHeader
        title="Beranda"
        description="Ringkasan operasional laboratorium · waktu Asia/Jakarta"
      />

      {!user?.lab_role ? (
        <div className="mb-3 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[13px] text-yellow-900">
          Peran Anda belum ditetapkan. Hubungi admin untuk pengaturan <b>peran laboratorium</b>.
        </div>
      ) : null}

      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Kpi label="Master pemeriksaan" value={loading ? "—" : totals.test} hint="Total tes aktif" />
        <Kpi label="Data staff" value={loading ? "—" : totals.staff} hint="Tenaga kesehatan terdaftar" />
        <Kpi
          label="STR/SIP perlu perhatian"
          value={loading ? "—" : totals.perhatian}
          hint="Kedaluwarsa atau ≤ 60 hari"
          tone={totals.perhatian > 0 ? "text-red-600" : "text-foreground"}
        />
        <Kpi label="Aktivitas hari ini" value={loading ? "—" : totals.auditHariIni} hint="Entri log audit" />
      </div>

      <div className="mb-3 grid gap-3 lg:grid-cols-2">
        <StrSipAlert warnings={warnings} />
        <InstrumentAlert items={alatPerhatian} />
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <TestCategoryBento categories={categories} loading={loading} />
        <AuditFeed entries={audit} canView={canViewAudit(user)} loading={loading} />
      </div>
    </div>
  );
}