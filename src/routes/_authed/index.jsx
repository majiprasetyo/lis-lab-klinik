import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  BadgeAlert,
  ClipboardList,
  FlaskConical,
  Handshake,
  LayoutDashboard,
  Microscope,
  RefreshCw,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Siren,
  Stethoscope,
  TestTube,
  Ticket,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { formatJamMenit } from "@/lib/format";
import { StrSipAlert } from "@/components/beranda/StrSipAlert";
import { InstrumentAlert } from "@/components/beranda/InstrumentAlert";
import { TestCategoryBento } from "@/components/beranda/TestCategoryBento";
import { AuditFeed } from "@/components/beranda/AuditFeed";
import { useBerandaData } from "@/hooks/useBerandaData";
import { useAntreanHarian } from "@/hooks/useAntreanHarian";
import { kartuUntukPeran, sapaanWaktu } from "@/lib/beranda-operasional";
import {
  canAksesWorklist,
  canHandleSpecimen,
  canManageMaster,
  canRegister,
  canValidasiHasil,
  canViewAudit,
  labelPeran,
} from "@/lib/roles";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/")({
  component: BerandaPage,
  head: () => ({ meta: [{ title: "Beranda · LIS Labkes Purwakarta" }] }),
});

const IKON_ALUR = {
  antreanLoket: Ticket,
  konsul: Stethoscope,
  bayar: Wallet,
  sampling: TestTube,
  periksa: Microscope,
  validasi: ShieldCheck,
  serah: Handshake,
};

/** Kartu metrik bergaya AILS: label kapital + ikon, angka besar, keterangan. Bisa diklik bila `to` diisi. */
function Kpi({
  label,
  value,
  hint,
  icon: Icon,
  tone = "text-foreground",
  ikon = "text-sky-600",
  to,
}) {
  const isi = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
          {label}
        </p>
        {Icon ? <Icon className={`h-4 w-4 shrink-0 ${ikon}`} /> : null}
      </div>
      <p className={`tnum mt-4 text-3xl font-extrabold leading-none ${tone}`}>
        {value ?? <span className="text-slate-300">···</span>}
      </p>
      {hint ? (
        <p className="mt-1.5 text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
    </>
  );
  const kelas =
    "block rounded-2xl border border-slate-200 bg-card p-4 shadow-sm";
  if (!to) return <div className={kelas}>{isi}</div>;
  return (
    <Link
      to={to}
      className={cn(
        kelas,
        "transition-all hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
      )}
    >
      {isi}
    </Link>
  );
}

/** Kartu tahap alur: angka besar, berwarna bila ada pekerjaan, klik = buka antreannya. */
function KartuAlur({ kartu, nilai, tambahan }) {
  const Icon = IKON_ALUR[kartu.key] || ClipboardList;
  const ada = (nilai ?? 0) > 0;
  return (
    <Link
      to={kartu.to}
      className={cn(
        "group flex flex-col rounded-2xl border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
        ada
          ? "border-sky-200 hover:border-sky-400"
          : "border-slate-200 hover:border-slate-300",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
          {kartu.label}
        </p>
        <span
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
            ada ? "bg-sky-600 text-white" : "bg-slate-100 text-slate-400",
          )}
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p
        className={cn(
          "tnum mt-2 text-3xl font-extrabold leading-none",
          nilai === null
            ? "text-slate-300"
            : ada
              ? "text-slate-900"
              : "text-slate-400",
        )}
      >
        {nilai === null ? "···" : nilai}
      </p>
      <p className="mt-1.5 text-[11px] text-muted-foreground">{kartu.hint}</p>
      {tambahan ? (
        <p className="mt-1 text-[11px] font-semibold text-amber-700">
          {tambahan}
        </p>
      ) : null}
      <span className="mt-auto pt-2 text-[11.5px] font-semibold text-sky-700 opacity-80 group-hover:opacity-100">
        Buka →
      </span>
    </Link>
  );
}

/** Tombol aksi cepat di hero sesuai peran. */
function AksiCepat({ user }) {
  const aksi = [
    canRegister(user) && {
      to: "/pendaftaran",
      label: "Daftar Pasien Baru",
      icon: UserPlus,
      utama: true,
    },
    canRegister(user) && {
      to: "/antrean",
      label: "Panggil Antrean",
      icon: Ticket,
    },
    canHandleSpecimen(user) && {
      to: "/sampling",
      label: "Scan Sampel",
      icon: ScanLine,
    },
    canAksesWorklist(user) && {
      to: "/worklist",
      label: "Worklist",
      icon: Microscope,
    },
    canValidasiHasil(user) && {
      to: "/validasi",
      label: "Validasi",
      icon: ShieldCheck,
    },
  ].filter(Boolean);
  if (!aksi.length) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {aksi.map((a) => (
        <Link
          key={a.to}
          to={a.to}
          className={cn(
            "inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-1",
            a.utama
              ? "bg-sky-600 text-white hover:bg-sky-700"
              : "border border-slate-200 bg-white text-slate-800 hover:border-sky-300 hover:bg-sky-50",
          )}
        >
          <a.icon className="h-4 w-4" />
          {a.label}
        </Link>
      ))}
    </div>
  );
}

/** Kepala dasbor: sapaan, ringkasan hari ini, waktu data diperbarui, dan aksi cepat. */
function HeroBeranda({ user, angka, diperbarui, memuat, onSegarkan }) {
  const [sapaan, setSapaan] = useState("Selamat datang");
  useEffect(() => {
    setSapaan(sapaanWaktu());
  }, []);
  const nama = user?.full_name || user?.email || "";
  return (
    <div className="mb-4 rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-100 via-slate-50 to-sky-50 px-6 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-700">
            <LayoutDashboard className="h-3 w-3" />
            {user?.lab_role
              ? labelPeran(user.lab_role)
              : "Laboratorium Klinik"}{" "}
            · Labkes Purwakarta
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {sapaan}
            {nama ? `, ${nama.split(" ")[0]}` : ""}
          </h1>
          <p className="mt-0.5 text-[13px] text-slate-600">
            {angka ? (
              <>
                Hari ini{" "}
                <b className="tnum text-slate-900">{angka.orderHariIni}</b>{" "}
                order masuk ·{" "}
                <b className="tnum text-slate-900">{angka.selesaiHariIni}</b>{" "}
                sudah selesai
              </>
            ) : (
              "Ringkasan operasional laboratorium · waktu Asia/Jakarta"
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-slate-500">
            {memuat && !diperbarui
              ? "Memuat data…"
              : diperbarui
                ? `Diperbarui ${formatJamMenit(diperbarui)} · otomatis tiap 1 menit`
                : ""}
          </span>
          <button
            type="button"
            onClick={onSegarkan}
            aria-label="Segarkan angka antrean"
            title="Segarkan sekarang"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <AksiCepat user={user} />
    </div>
  );
}

/** Pita peringatan CITO / sampel ulang bila ada. */
function PitaPerhatian({ angka }) {
  if (!angka || (!angka.cito && !angka.sampelUlang)) return null;
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {angka.cito ? (
        <Link
          to="/order"
          className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] font-semibold text-red-800 hover:border-red-300"
        >
          <Siren className="h-4 w-4" />
          <span className="tnum">{angka.cito}</span> order CITO masih berjalan
        </Link>
      ) : null}
      {angka.sampelUlang ? (
        <Link
          to="/sampling"
          className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] font-semibold text-amber-900 hover:border-amber-300"
        >
          <RotateCcw className="h-4 w-4" />
          <span className="tnum">{angka.sampelUlang}</span> order perlu sampel
          ulang
        </Link>
      ) : null}
    </div>
  );
}

function BerandaPage() {
  const { user } = useAuth();
  const { loading, categories, warnings, alatPerhatian, audit, totals } =
    useBerandaData();
  const { angka, memuat, diperbarui, segarkan } = useAntreanHarian();
  const kartu = kartuUntukPeran(user, angka || {});
  const admin = canManageMaster(user) || canViewAudit(user);

  return (
    <div>
      <HeroBeranda
        user={user}
        angka={angka}
        diperbarui={diperbarui}
        memuat={memuat}
        onSegarkan={segarkan}
      />

      {!user?.lab_role ? (
        <div className="mb-3 rounded-xl border border-yellow-300 bg-yellow-50 px-3 py-2 text-[13px] text-yellow-900">
          Peran Anda belum ditetapkan. Hubungi admin untuk pengaturan{" "}
          <b>peran laboratorium</b>.
        </div>
      ) : null}

      <p className="mb-2 flex items-center justify-between text-[12px]">
        <span className="font-extrabold uppercase tracking-wider text-slate-800">
          Antrean kerja saat ini
        </span>
        <span className="text-slate-500">
          Klik kartu untuk membuka antreannya
        </span>
      </p>
      <div
        className={cn(
          "mb-4 grid grid-cols-2 gap-3",
          kartu.length >= 5
            ? "md:grid-cols-3 xl:grid-cols-6"
            : "lg:grid-cols-4",
        )}
      >
        {kartu.map((k) => (
          <KartuAlur
            key={k.key}
            kartu={k}
            nilai={angka ? angka[k.key] : null}
            tambahan={
              k.key === "sampling" && angka?.samplingBelumBayar
                ? `+${angka.samplingBelumBayar} belum bayar`
                : null
            }
          />
        ))}
      </div>

      <PitaPerhatian angka={angka} />

      <div className="mb-3 grid gap-3 lg:grid-cols-2">
        <StrSipAlert warnings={warnings} />
        <InstrumentAlert items={alatPerhatian} />
      </div>

      <p className="mb-2 mt-6 flex items-center justify-between text-[12px]">
        <span className="font-extrabold uppercase tracking-wider text-slate-800">
          Ringkasan administrasi
        </span>
        <span className="text-slate-500">Data master &amp; SDM</span>
      </p>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Master pemeriksaan"
          value={loading ? null : totals.test}
          hint="Total tes aktif"
          icon={FlaskConical}
          to={admin ? "/master-pemeriksaan" : undefined}
        />
        <Kpi
          label="Data pegawai"
          value={loading ? null : totals.staff}
          hint="Tenaga kesehatan terdaftar"
          icon={Users}
          to="/staff"
        />
        <Kpi
          label="STR/SIP perlu perhatian"
          value={loading ? null : totals.perhatian}
          hint="Kedaluwarsa atau ≤ 60 hari"
          icon={BadgeAlert}
          ikon={totals.perhatian > 0 ? "text-red-500" : "text-emerald-500"}
          tone={totals.perhatian > 0 ? "text-red-600" : "text-emerald-600"}
          to="/staff"
        />
        <Kpi
          label="Aktivitas hari ini"
          value={loading ? null : totals.auditHariIni}
          hint="Entri log audit"
          icon={Activity}
          ikon="text-amber-500"
          to={canViewAudit(user) ? "/audit-log" : undefined}
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <TestCategoryBento categories={categories} loading={loading} />
        <AuditFeed
          entries={audit}
          canView={canViewAudit(user)}
          loading={loading}
        />
      </div>
    </div>
  );
}
