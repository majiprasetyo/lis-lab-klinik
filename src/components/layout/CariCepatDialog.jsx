import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ClipboardList, Loader2, Search, UserRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { StatusBadge } from "@/components/common/StatusBadge";
import { navUntuk } from "@/lib/navigation";
import { useAntreanHarian } from "@/hooks/useAntreanHarian";
import { badgeUntukRute } from "@/lib/beranda-operasional";
import { metaOrder } from "@/lib/order-meta";
import { formatTanggal } from "@/lib/format";
import { isDokter } from "@/lib/roles";
import { cariCepatFn } from "@/lib/server-fns";

/**
 * Dialog pencarian cepat global (Ctrl+K / Cmd+K).
 * Mencari menu navigasi (instan) + Order (no. lab, nama, no. RM) + Pasien (nama, no. RM, NIK).
 */
export function CariCepatDialog({ user, open, onOpenChange }) {
  const navigate = useNavigate();
  const cariServer = useServerFn(cariCepatFn);
  const { angka } = useAntreanHarian();

  const [q, setQ] = useState("");
  const [hasil, setHasil] = useState({ orders: [], patients: [] });
  const [memuat, setMemuat] = useState(false);
  const reqRef = useRef(0);

  // Pintasan global Ctrl+K / Cmd+K dari halaman mana pun.
  useEffect(() => {
    function onKey(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpenChange]);

  // Reset saat dialog ditutup.
  useEffect(() => {
    if (!open) {
      setQ("");
      setHasil({ orders: [], patients: [] });
      setMemuat(false);
    }
  }, [open]);

  const semuaMenu = useMemo(() => navUntuk(user), [user]);
  const kata = q.trim().toLowerCase();

  const menuCocok = useMemo(() => {
    if (!kata) return semuaMenu.slice(0, 8);
    return semuaMenu
      .filter(
        (m) =>
          m.label.toLowerCase().includes(kata) ||
          (m.grup && m.grup.toLowerCase().includes(kata)) ||
          m.to.toLowerCase().includes(kata),
      )
      .slice(0, 8);
  }, [semuaMenu, kata]);

  // Pencarian server (Order & Pasien) dengan debounce 240ms.
  useEffect(() => {
    if (!open) return undefined;
    const bersih = q.trim();
    if (bersih.length < 2) {
      setHasil({ orders: [], patients: [] });
      setMemuat(false);
      return undefined;
    }
    const id = ++reqRef.current;
    setMemuat(true);
    const timer = setTimeout(() => {
      cariServer({ data: { q: bersih } })
        .then((res) => {
          if (reqRef.current === id) {
            setHasil({
              orders: res?.orders || [],
              patients: res?.patients || [],
            });
          }
        })
        .catch(() => {
          if (reqRef.current === id) setHasil({ orders: [], patients: [] });
        })
        .finally(() => {
          if (reqRef.current === id) setMemuat(false);
        });
    }, 240);
    return () => clearTimeout(timer);
  }, [q, open, cariServer]);

  function buka(to, params) {
    onOpenChange(false);
    if (params) navigate({ to, params });
    else navigate({ to });
  }

  function bukaOrder(o) {
    if (isDokter(user) && o.status === "menunggu_konsul") {
      buka("/konsul/$orderId", { orderId: o.id });
      return;
    }
    buka("/order/$orderId", { orderId: o.id });
  }

  const kosong =
    !memuat &&
    menuCocok.length === 0 &&
    hasil.orders.length === 0 &&
    hasil.patients.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Pencarian Cepat</DialogTitle>
        <DialogDescription className="sr-only">
          Cari nomor lab, nama pasien, nomor RM, NIK, atau menu navigasi.
        </DialogDescription>
        <Command
          shouldFilter={false}
          className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-slate-500"
        >
          <div className="relative">
            <CommandInput
              value={q}
              onValueChange={setQ}
              placeholder="Cari no. lab, nama pasien, no. RM, NIK, atau menu…"
              className="pr-10"
            />
            {memuat ? (
              <Loader2 className="pointer-events-none absolute right-10 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-sky-600" />
            ) : null}
          </div>

          <CommandList className="max-h-[60vh] py-1">
            {kosong ? (
              <CommandEmpty className="py-8 text-center text-[13px] text-slate-500">
                Tidak ada hasil untuk &ldquo;{q.trim()}&rdquo;.
              </CommandEmpty>
            ) : null}

            {hasil.orders.length > 0 ? (
              <CommandGroup heading="Order / Kunjungan">
                {hasil.orders.map((o) => {
                  const st = metaOrder(o.status);
                  return (
                    <CommandItem
                      key={`order-${o.id}`}
                      value={`order-${o.id}`}
                      onSelect={() => bukaOrder(o)}
                      className="mx-1 cursor-pointer rounded-lg px-2.5 py-2"
                    >
                      <ClipboardList className="h-4 w-4 shrink-0 text-sky-600" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="tnum text-[13px] font-bold text-slate-900">
                            {o.no_lab}
                          </span>
                          {o.prioritas === "cito" ? (
                            <StatusBadge tone="red">CITO</StatusBadge>
                          ) : null}
                          <span className="truncate text-[13px] font-medium text-slate-700">
                            {o.nama_pasien}
                          </span>
                        </div>
                        <p className="tnum text-[11px] text-slate-500">
                          {o.no_rm || "—"}
                          {o.tgl_permintaan
                            ? ` · ${formatTanggal(o.tgl_permintaan)}`
                            : ""}
                        </p>
                      </div>
                      <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}

            {hasil.patients.length > 0 ? (
              <>
                {hasil.orders.length > 0 ? <CommandSeparator /> : null}
                <CommandGroup heading="Pasien">
                  {hasil.patients.map((p) => (
                    <CommandItem
                      key={`pasien-${p.id}`}
                      value={`pasien-${p.id}`}
                      onSelect={() =>
                        buka("/pasien/$patientId", { patientId: p.id })
                      }
                      className="mx-1 cursor-pointer rounded-lg px-2.5 py-2"
                    >
                      <UserRound className="h-4 w-4 shrink-0 text-emerald-600" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-slate-900">
                          {p.nama}
                        </p>
                        <p className="tnum text-[11px] text-slate-500">
                          {p.no_rm || "—"}
                          {p.jenis_kelamin ? ` · ${p.jenis_kelamin}` : ""}
                          {p.tgl_lahir
                            ? ` · Lahir ${formatTanggal(p.tgl_lahir)}`
                            : ""}
                          {p.nik ? ` · NIK ${p.nik}` : ""}
                        </p>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            ) : null}

            {menuCocok.length > 0 ? (
              <>
                {hasil.orders.length > 0 || hasil.patients.length > 0 ? (
                  <CommandSeparator />
                ) : null}
                <CommandGroup
                  heading={kata ? "Menu Navigasi" : "Pintasan Menu"}
                >
                  {menuCocok.map((item) => {
                    const Icon = item.icon;
                    const jumlah = badgeUntukRute(item.to, angka);
                    return (
                      <CommandItem
                        key={`menu-${item.to}`}
                        value={`menu-${item.to}`}
                        onSelect={() => buka(item.to)}
                        className="mx-1 cursor-pointer rounded-lg px-2.5 py-2"
                      >
                        <Icon className="h-4 w-4 shrink-0 text-slate-500" />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-800">
                          {item.label}
                        </span>
                        {item.grup ? (
                          <span className="hidden text-[11px] text-slate-400 sm:inline">
                            {item.grup}
                          </span>
                        ) : null}
                        {jumlah > 0 ? (
                          <span className="tnum rounded-full bg-sky-100 px-1.5 py-0.5 text-[10.5px] font-bold leading-none text-sky-800">
                            {jumlah > 99 ? "99+" : jumlah}
                          </span>
                        ) : null}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </>
            ) : null}

            {kata.length === 1 ? (
              <p className="px-4 py-2 text-[11.5px] text-slate-400">
                Ketik minimal 2 huruf/angka untuk mencari order &amp; pasien.
              </p>
            ) : null}
          </CommandList>

          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <Search className="h-3 w-3 text-slate-400" />
              Ketik no. lab, nama pasien, no. RM, atau nama menu
            </span>
            <span className="hidden gap-2 sm:flex">
              <span>↑↓ pilih</span>
              <span>↵ buka</span>
              <span>Esc tutup</span>
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
