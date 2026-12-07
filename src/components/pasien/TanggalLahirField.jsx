import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/common/Field";
import { pesanTanggalLahir, tanggalValid, usiaLengkap } from "@/lib/pasien";

const dua = (n) => String(n).padStart(2, "0");

/** YYYY-MM-DD → "DD/MM/YYYY" */
function keTeks(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/** 8 angka (DDMMYYYY) → YYYY-MM-DD, atau "" bila tanggal tidak ada. */
function keIso(angka) {
  if (angka.length !== 8) return "";
  const iso = `${angka.slice(4, 8)}-${angka.slice(2, 4)}-${angka.slice(0, 2)}`;
  return tanggalValid(iso) ? iso : "";
}

/** Sisipkan garis miring otomatis: 15081990 → 15/08/1990 */
function topeng(angka) {
  if (angka.length <= 2) return angka;
  if (angka.length <= 4) return `${angka.slice(0, 2)}/${angka.slice(2)}`;
  return `${angka.slice(0, 2)}/${angka.slice(2, 4)}/${angka.slice(4, 8)}`;
}

const dariAngka = (v) => String(v || "").replace(/\D/g, "").slice(0, 8);

export function TanggalLahirField({ value, onChange, dariNik }) {
  const [teks, setTeks] = useState(() => keTeks(value));
  const [buka, setBuka] = useState(false);

  const angka = dariAngka(teks);
  const iso = keIso(angka);
  const lengkap = angka.length === 8;
  const pesan = lengkap ? pesanTanggalLahir(iso) : "";
  const usia = iso && !pesan ? usiaLengkap(iso) : "";

  // Sinkron bila nilai diisi dari luar (mis. otomatis dari NIK).
  useEffect(() => {
    const dariTeks = pesan ? "" : iso;
    if (value !== dariTeks) setTeks(keTeks(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function ubah(e) {
    const a = dariAngka(e.target.value);
    setTeks(topeng(a));
    const hasil = keIso(a);
    const salah = a.length === 8 ? pesanTanggalLahir(hasil) : "";
    onChange(salah ? "" : hasil);
  }

  const dipilih = tanggalValid(iso);

  return (
    <>
      <div className="relative">
        <Input
          value={teks}
          inputMode="numeric"
          autoComplete="off"
          placeholder="DD/MM/YYYY"
          className={pesan ? "pr-9 border-red-400 focus:ring-red-300" : "pr-9"}
          onChange={ubah}
        />
        <Popover open={buka} onOpenChange={setBuka}>
          <PopoverTrigger asChild>
            <button
              type="button"
              title="Pilih dari kalender (opsional)"
              className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <CalendarDays className="h-4 w-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-auto p-0">
            <Calendar
              mode="single"
              selected={dipilih || undefined}
              defaultMonth={dipilih || new Date()}
              captionLayout="dropdown-buttons"
              fromYear={new Date().getFullYear() - 120}
              toYear={new Date().getFullYear()}
              disabled={{ after: new Date() }}
              onSelect={(dt) => {
                if (!dt) return;
                const hasil = `${dt.getFullYear()}-${dua(dt.getMonth() + 1)}-${dua(dt.getDate())}`;
                setTeks(keTeks(hasil));
                onChange(hasil);
                setBuka(false);
              }}
            />
          </PopoverContent>
        </Popover>
      </div>

      <span className="mt-1 flex items-center justify-between gap-2 text-[11px]">
        <span className="text-muted-foreground">Ketik 8 angka, contoh 15081990</span>
        {usia ? <span className="tnum font-semibold text-foreground">{usia}</span> : null}
      </span>
      {pesan ? (
        <span className="mt-0.5 block text-[11px] font-semibold text-red-600">{pesan}</span>
      ) : null}
      {dariNik && iso && !pesan ? (
        <span className="mt-0.5 block text-[11px] text-muted-foreground">
          diisi dari NIK, cek kembali
        </span>
      ) : null}
    </>
  );
}