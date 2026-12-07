import { Fragment } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { navUntuk } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function SidebarNav({ user, onNavigate }) {
  const { pathname } = useLocation();
  const items = navUntuk(user);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-white/10 px-4 py-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-400">
          UPTD Labkes
        </p>
        <p className="mt-1 text-[13px] font-semibold leading-snug text-white">
          Kabupaten Purwakarta
        </p>
        <p className="mt-1 text-[11px] leading-snug text-slate-400">
          Laboratory Information System
        </p>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {items.map((item, idx) => {
          const Icon = item.icon;
          const active =
            item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
          const judulGrup = item.grup && items[idx - 1]?.grup !== item.grup;
          return (
            <Fragment key={item.to}>
              {judulGrup ? (
                <p className="px-2.5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  {item.grup}
                </p>
              ) : null}
              <Link
                to={item.to}
                onClick={onNavigate}
                className={cn(
                  "flex items-center gap-2.5 rounded px-2.5 py-2 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-teal-500/15 text-white"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded",
                    active ? "bg-teal-500 text-white" : "bg-white/5 text-slate-300"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            </Fragment>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-4 py-3">
        <p className="text-[11px] leading-relaxed text-slate-400">
          KMK HK.01.07/MENKES/2011/2022
        </p>
        <p className="text-[11px] leading-relaxed text-slate-500">
          SK Kadinkes 400.7.1/389-Dinkes/X/2023
        </p>
      </div>
    </div>
  );
}