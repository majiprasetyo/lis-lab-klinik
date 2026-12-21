import { useEffect, useState } from "react";
import {
  ChevronDown,
  KeyRound,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/AuthContext";
import { labelPeran } from "@/lib/roles";
import { PetugasAktifChip } from "@/components/layout/PetugasAktif";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { keluarPetugas } from "@/lib/petugas";

function jamJakarta() {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  });
  const p = Object.fromEntries(
    fmt.formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second} WIB`;
}

function inisialNama(user) {
  const sumber = String(user?.full_name || user?.email || "?").trim();
  const bagian = sumber.split(/\s+/).filter(Boolean);
  if (bagian.length >= 2) return `${bagian[0][0]}${bagian[1][0]}`.toUpperCase();
  return sumber.slice(0, 2).toUpperCase();
}

export function TopBar({ user, onOpenMenu, onOpenCari }) {
  const { logout } = useAuth();
  const [jam, setJam] = useState("");

  useEffect(() => {
    setJam(jamJakarta());
    const id = setInterval(() => setJam(jamJakarta()), 1000);
    return () => clearInterval(id);
  }, []);

  const nama = user?.full_name || user?.email || "—";
  const peran = labelPeran(user?.lab_role);

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2.5 border-b border-slate-200 bg-white/95 px-3 backdrop-blur md:gap-3 md:px-6">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Buka menu"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-foreground lg:hidden"
      >
        <Menu className="h-4 w-4" />
      </button>

      <div className="min-w-0 flex-1">
        <p
          className="truncate text-[13px] font-semibold leading-tight text-foreground"
          title="UPTD Laboratorium Kesehatan Kabupaten Purwakarta"
        >
          <span className="xl:hidden">UPTD Labkes Kab. Purwakarta</span>
          <span className="hidden xl:inline">
            UPTD Laboratorium Kesehatan Kabupaten Purwakarta
          </span>
        </p>
        <p className="hidden text-[11px] leading-tight text-muted-foreground sm:block">
          Jl. Kapten Halim No.1, Purwakarta · Layanan Laboratorium Klinik
        </p>
      </div>

      {onOpenCari ? (
        <button
          type="button"
          onClick={onOpenCari}
          aria-label="Pencarian cepat (Ctrl+K)"
          title="Pencarian cepat (Ctrl+K)"
          className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 text-[12.5px] text-slate-500 transition-colors hover:border-sky-300 hover:bg-white hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 sm:w-56 md:w-64 lg:w-72"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="hidden flex-1 truncate text-left sm:inline">
            Cari no. lab, pasien, menu…
          </span>
          <kbd className="hidden rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-500 sm:inline-block">
            Ctrl K
          </kbd>
        </button>
      ) : null}

      <div className="hidden rounded-xl border border-slate-200 px-2.5 py-1 text-right xl:block">
        <p className="tnum text-[11px] font-medium leading-tight text-foreground">
          {jam || "—"}
        </p>
        <p className="text-[10px] uppercase tracking-wide leading-tight text-muted-foreground">
          Waktu server
        </p>
      </div>

      <PetugasAktifChip user={user} />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Menu akun"
            className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 text-left transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-[11px] font-bold text-sky-800">
              {inisialNama(user)}
            </span>
            <span className="hidden max-w-[140px] sm:block">
              <span className="block truncate text-[12px] font-semibold leading-tight text-foreground">
                {nama}
              </span>
              <span className="block truncate text-[10.5px] font-medium leading-tight text-sky-700">
                {peran}
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5">
          <DropdownMenuLabel className="px-2 py-1.5 font-normal">
            <p className="truncate text-[13px] font-semibold text-foreground">
              {nama}
            </p>
            {user?.full_name && user.full_name !== user?.email ? (
              <p className="truncate text-[11.5px] text-muted-foreground">
                {user?.email}
              </p>
            ) : null}
            <div className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-0.5">
              <ShieldCheck className="h-3 w-3 text-sky-600" />
              <span className="text-[11px] font-bold text-sky-700">
                {peran}
              </span>
            </div>
            {jam ? (
              <p className="tnum mt-1.5 text-[10.5px] text-muted-foreground xl:hidden">
                {jam}
              </p>
            ) : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            asChild
            className="cursor-pointer rounded-lg text-[12.5px]"
          >
            <Link to="/ganti-password" className="flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5 text-slate-500" />
              Ganti password
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="cursor-pointer rounded-lg text-[12.5px] text-red-700 focus:bg-red-50 focus:text-red-800"
            onSelect={() => {
              keluarPetugas();
              logout();
            }}
          >
            <LogOut className="mr-2 h-3.5 w-3.5" />
            Keluar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
