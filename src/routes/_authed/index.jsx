import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, BadgeAlert, FlaskConical, LayoutDashboard, Users } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { formatJamMenit } from "@/lib/format";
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

/** Kartu metrik bergaya AILS: label kapital + ikon, angka besar, keterangan. */
function Kpi({ label, value, hint, icon: Icon, tone = "text-foreground", ikon = "text-sky-600" }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-card p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">{label}</p>
        {Icon ? <Icon className={`h-4 w-4 shrink-0 ${ikon}`} /> : null}
      </div>
      <p className={`tnum mt-4 text-3xl font-extrabold leading-none ${tone}`}>
        {value ?? <span className="text-slate-300">···</span>}
      </p>
      {hint ? <p className="mt-1.5 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Kepala dasbor: chip, judul besar, waktu data dimuat, dan status sistem. */
function HeroBeranda({ loading }) {
  const [dimuat, setDimuat] = useState(null);
  useEffect(() => {
    if (!loading) setDimuat(new Date());
  }, [loading]);
  return (
    <div className="mb-4 rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-100 via-slate-50 to-sky-50 px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-700">
            <LayoutDashboard className="h-3 w-3" />
            Laboratorium Klinik · Labkes Purwakarta
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Beranda Laboratorium
          </h1>
          <p className="mt-0.5 text-[13px] text-slate-600">
            Ringkasan operasional laboratorium · waktu Asia/Jakarta
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-slate-500">
            {loading ? "Memuat data…" : dimuat ? `Diperbarui ${formatJamMenit(dimuat)}` : ""}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-800 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Sistem berjalan
          </span>
        </div>
      </div>
    </div>
  );
}

function BerandaPage() {
  const { user } = useAuth();
  const { loading, categories, warnings, alatPerhatian, audit, totals } = useBerandaData();

  return (
    <div>
      <HeroBeranda loading={loading} />

      {!user?.lab_role ? (
        <div className="mb-3 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[13px] text-yellow-900">
          Peran Anda belum ditetapkan. Hubungi admin untuk pengaturan <b>peran laboratorium</b>.
        </div>
      ) : null}

      <p className="mb-2 flex items-center justify-between text-[12px]">
        <span className="font-extrabold uppercase tracking-wider text-slate-800">
          Metrik operasional
        </span>
        <span className="text-slate-500">Data langsung dari sistem</span>
      </p>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Master pemeriksaan"
          value={loading ? null : totals.test}
          hint="Total tes aktif"
          icon={FlaskConical}
        />
        <Kpi
          label="Data pegawai"
          value={loading ? null : totals.staff}
          hint="Tenaga kesehatan terdaftar"
          icon={Users}
        />
        <Kpi
          label="STR/SIP perlu perhatian"
          value={loading ? null : totals.perhatian}
          hint="Kedaluwarsa atau ≤ 60 hari"
          icon={BadgeAlert}
          ikon={totals.perhatian > 0 ? "text-red-500" : "text-emerald-500"}
          tone={totals.perhatian > 0 ? "text-red-600" : "text-emerald-600"}
        />
        <Kpi
          label="Aktivitas hari ini"
          value={loading ? null : totals.auditHariIni}
          hint="Entri log audit"
          icon={Activity}
          ikon="text-amber-500"
        />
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
