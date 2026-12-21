import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  ChevronDown,
  FlaskConical,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from "lucide-react";
import {
  GRUP_DEFAULT_TERBUKA,
  kelompokkanNav,
  navUntuk,
  ruteAktifUntuk,
} from "@/lib/navigation";
import { useAntreanHarian } from "@/hooks/useAntreanHarian";
import { badgeUntukRute } from "@/lib/beranda-operasional";
import { cn } from "@/lib/utils";

const kunciGrup = (email) => `lis.sidebar.grup.${email || "anon"}`;

function bacaGrupTerbuka(email) {
  try {
    const raw = localStorage.getItem(kunciGrup(email));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch {
    /* localStorage tidak tersedia */
  }
  return new Set(GRUP_DEFAULT_TERBUKA);
}

function simpanGrupTerbuka(email, setGrup) {
  try {
    localStorage.setItem(kunciGrup(email), JSON.stringify([...setGrup]));
  } catch {
    /* abaikan */
  }
}

/**
 * Sidebar terang bergaya AILS dengan pencarian cepat dan grup menu yang dapat dilipat.
 * `ciut` = hanya ikon (nama menu muncul sebagai tooltip);
 * `onCiut` menampilkan tombol ciutkan/lebarkan (tidak dipakai di menu ponsel).
 */
export function SidebarNav({ user, onNavigate, ciut = false, onCiut }) {
  const { pathname } = useLocation();
  const { angka } = useAntreanHarian();
  const [cari, setCari] = useState("");
  const [grupTerbuka, setGrupTerbuka] = useState(
    () => new Set(GRUP_DEFAULT_TERBUKA),
  );
  const cariRef = useRef(null);
  const fokusCariSetelahBuka = useRef(false);

  const items = useMemo(() => navUntuk(user), [user]);

  const activeTo = useMemo(
    () => ruteAktifUntuk(items, pathname),
    [items, pathname],
  );
  const grupAktif = useMemo(
    () => items.find((item) => item.to === activeTo)?.grup ?? null,
    [items, activeTo],
  );

  useEffect(() => {
    const tersimpan = bacaGrupTerbuka(user?.email);
    if (grupAktif) tersimpan.add(grupAktif);
    setGrupTerbuka(tersimpan);
  }, [user?.email]);

  useEffect(() => {
    if (!grupAktif) return;
    setGrupTerbuka((prev) => {
      if (prev.has(grupAktif)) return prev;
      const next = new Set(prev);
      next.add(grupAktif);
      return next;
    });
  }, [grupAktif]);

  useEffect(() => {
    if (!ciut && fokusCariSetelahBuka.current) {
      fokusCariSetelahBuka.current = false;
      cariRef.current?.focus();
    }
  }, [ciut]);

  const kataCari = cari.trim().toLowerCase();
  const sedangCari = kataCari.length > 0;

  const kelompokTampil = useMemo(() => {
    if (!sedangCari || ciut) return kelompokkanNav(items);
    const cocok = items.filter(
      (item) =>
        item.label.toLowerCase().includes(kataCari) ||
        (item.grup && item.grup.toLowerCase().includes(kataCari)),
    );
    return kelompokkanNav(cocok);
  }, [items, kataCari, sedangCari, ciut]);

  function toggleGrup(namaGrup) {
    setGrupTerbuka((prev) => {
      const next = new Set(prev);
      if (next.has(namaGrup)) next.delete(namaGrup);
      else next.add(namaGrup);
      simpanGrupTerbuka(user?.email, next);
      return next;
    });
  }

  function handleKlikItem() {
    if (onNavigate) {
      setCari("");
      onNavigate();
    }
  }

  return (
    <div className="flex h-full flex-col bg-white">
      <div
        className={cn(
          "flex items-center gap-2.5 border-b border-slate-200",
          ciut ? "justify-center px-2 py-3.5" : "px-4 py-3.5",
          !onCiut && "pr-12",
        )}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-600">
          <FlaskConical className="h-[18px] w-[18px]" />
        </span>
        {ciut ? null : (
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[13px] font-extrabold leading-tight text-slate-900">
              LIS Labkes
              <span className="rounded-full border border-sky-200 bg-sky-50 px-1.5 text-[9.5px] font-bold uppercase tracking-wider text-sky-700">
                PWK
              </span>
            </p>
            <p className="truncate text-[11px] leading-snug text-slate-500">
              UPTD Labkes Kab. Purwakarta
            </p>
          </div>
        )}
      </div>

      {ciut ? (
        onCiut ? (
          <div className="px-2 pt-2">
            <button
              type="button"
              onClick={() => {
                fokusCariSetelahBuka.current = true;
                onCiut();
              }}
              title="Cari menu"
              aria-label="Cari menu"
              className="flex w-full items-center justify-center rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>
        ) : null
      ) : (
        <div className="border-b border-slate-100 px-2.5 py-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              ref={cariRef}
              type="text"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && cari) {
                  e.stopPropagation();
                  setCari("");
                }
              }}
              placeholder="Cari menu..."
              aria-label="Cari menu navigasi"
              className="h-8 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-7 text-[12.5px] text-slate-800 placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100"
            />
            {cari ? (
              <button
                type="button"
                onClick={() => {
                  setCari("");
                  cariRef.current?.focus();
                }}
                aria-label="Hapus pencarian menu"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      )}

      <nav
        className={cn(
          "flex-1 overflow-y-auto",
          ciut ? "space-y-0.5 px-2 py-2" : "space-y-1 p-2.5",
        )}
      >
        {kelompokTampil.length === 0 ? (
          <div className="px-2 py-6 text-center">
            <p className="text-[12px] font-medium text-slate-500">
              Menu tidak ditemukan
            </p>
            <button
              type="button"
              onClick={() => setCari("")}
              className="mt-1.5 text-[11.5px] font-semibold text-sky-700 hover:underline"
            >
              Reset pencarian
            </button>
          </div>
        ) : (
          kelompokTampil.map((kelompok, idx) => {
            const terbuka =
              ciut ||
              !kelompok.grup ||
              sedangCari ||
              grupTerbuka.has(kelompok.grup);
            const punyaAktif = kelompok.items.some(
              (item) => item.to === activeTo,
            );
            const totalBadgeGrup = kelompok.items.reduce(
              (sum, item) => sum + badgeUntukRute(item.to, angka),
              0,
            );

            return (
              <Fragment key={kelompok.grup ?? `utama-${idx}`}>
                {kelompok.grup ? (
                  ciut ? (
                    idx > 0 ? (
                      <div className="mx-2 my-2 h-px bg-slate-200" />
                    ) : null
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleGrup(kelompok.grup)}
                      aria-expanded={terbuka}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-slate-100/80",
                        idx > 0 && "mt-1.5",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                        <span className="truncate">{kelompok.grup}</span>
                        {!terbuka && punyaAktif ? (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-600"
                            title="Halaman aktif berada di grup ini"
                          />
                        ) : null}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {!terbuka && totalBadgeGrup > 0 ? (
                          <span className="tnum rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold leading-none text-sky-800">
                            {totalBadgeGrup > 99 ? "99+" : totalBadgeGrup}
                          </span>
                        ) : null}
                        <ChevronDown
                          className={cn(
                            "h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150",
                            !terbuka && "-rotate-90",
                          )}
                        />
                      </span>
                    </button>
                  )
                ) : null}

                {terbuka ? (
                  <div className="space-y-0.5">
                    {kelompok.items.map((item) => {
                      const Icon = item.icon;
                      const active = item.to === activeTo;
                      const jumlah = badgeUntukRute(item.to, angka);
                      const teksBadge = jumlah > 99 ? "99+" : String(jumlah);
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={handleKlikItem}
                          title={
                            ciut
                              ? jumlah > 0
                                ? `${item.label} (${jumlah})`
                                : item.label
                              : undefined
                          }
                          aria-label={
                            ciut
                              ? jumlah > 0
                                ? `${item.label}, ${jumlah} antrean`
                                : item.label
                              : undefined
                          }
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "relative flex items-center gap-2.5 rounded-xl text-[13px] font-semibold transition-colors",
                            ciut ? "justify-center p-2" : "px-2.5 py-1.5",
                            active
                              ? "bg-sky-700 text-white shadow-sm"
                              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                          )}
                        >
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0",
                              active ? "text-white" : "text-slate-400",
                            )}
                          />
                          {ciut ? (
                            jumlah > 0 ? (
                              <span
                                className={cn(
                                  "tnum absolute right-1 top-0.5 min-w-[16px] rounded-full px-1 text-center text-[9.5px] font-bold leading-[15px]",
                                  active
                                    ? "bg-white text-sky-800"
                                    : "bg-sky-600 text-white",
                                )}
                              >
                                {jumlah > 9 ? "9+" : jumlah}
                              </span>
                            ) : null
                          ) : (
                            <>
                              <span className="min-w-0 flex-1 truncate">
                                {item.label}
                              </span>
                              {jumlah > 0 ? (
                                <span
                                  className={cn(
                                    "tnum shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-none",
                                    active
                                      ? "bg-white/20 text-white"
                                      : "bg-sky-100 text-sky-800",
                                  )}
                                >
                                  {teksBadge}
                                </span>
                              ) : null}
                            </>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
              </Fragment>
            );
          })
        )}
      </nav>

      <div className="border-t border-slate-200 p-2">
        {onCiut ? (
          <button
            type="button"
            onClick={onCiut}
            title={ciut ? "Lebarkan menu" : "Ciutkan menu"}
            className={cn(
              "flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-[12px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800",
              ciut && "justify-center px-2",
            )}
          >
            {ciut ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4" />
                Ciutkan menu
              </>
            )}
          </button>
        ) : null}
        {ciut ? null : (
          <p
            className="px-2.5 pt-1 text-[10.5px] leading-relaxed text-slate-500"
            title={
              "Dasar hukum:\nKMK HK.01.07/MENKES/2011/2022\nSK Kadinkes 400.7.1/389-Dinkes/X/2023"
            }
          >
            Dasar hukum: KMK 2011/2022 · SK Kadinkes 389/2023
          </p>
        )}
      </div>
    </div>
  );
}
