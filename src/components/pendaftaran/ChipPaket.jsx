import { useState } from "react";
import { Check, CheckSquare, ChevronDown, Package, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { rupiah } from "@/lib/format";
import { labelVarian } from "@/lib/paket-grup";
import { cn } from "@/lib/utils";

const CHIP = "flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition";
const AKTIF = "border-teal-600 bg-teal-600 text-white";
const PASIF = "border-border bg-card hover:bg-muted";

function RingkasVarian({ paket }) {
  const isi = Array.isArray(paket.test_kode) ? paket.test_kode.length : 0;
  return (
    <span className="tnum text-[10px] opacity-80">
      {isi} tes{paket.tarif ? ` · Rp ${rupiah(paket.tarif)}` : ""}
    </span>
  );
}

/** Isi kartu paket: ikon, nama, jumlah tes, tarif, tanda centang. */
function IsiKartu({ ikon: Ikon = Package, judul, paket, aktif, jumlahVarian = 0, isiSingkat }) {
  const isi = Array.isArray(paket?.test_kode) ? paket.test_kode.length : 0;
  return (
    <>
      {aktif ? (
        <CheckSquare className="absolute right-2 top-2 h-5 w-5 fill-primary text-white" />
      ) : null}
      <Ikon className={cn("h-7 w-7", aktif ? "text-primary" : "text-sky-600")} strokeWidth={1.7} />
      <span className="line-clamp-2 text-[13px] font-bold leading-tight text-foreground">
        {judul}
      </span>
      <span className="text-[11px] text-muted-foreground">
        {jumlahVarian > 1 && !aktif ? `${jumlahVarian} varian` : `${isi} pemeriksaan`}
      </span>
      {isiSingkat ? (
        <span className="text-[10px] leading-tight text-muted-foreground">{isiSingkat}</span>
      ) : null}
      {paket?.tarif ? (
        <span className="tnum text-[14px] font-bold text-primary">Rp {rupiah(paket.tarif)}</span>
      ) : null}
    </>
  );
}

const KARTU =
  "relative flex min-h-[124px] w-full flex-col items-center justify-center gap-1 rounded-xl border px-2 py-3 text-center transition";
const KARTU_AKTIF = "border-primary bg-sky-50 ring-1 ring-primary";
const KARTU_PASIF = "border-border bg-card hover:border-sky-300 hover:bg-sky-50/40";

/** Satu chip paket: chip biasa, atau chip bergrup varian dengan popover pilihan. `kartu` = tampil sebagai kartu besar. */
export function ChipPaket({
  dasar,
  varian = [],
  aktifKode,
  onToggle,
  onPilihVarian,
  kartu,
  ikon,
  isiSingkat = "",
}) {
  const [buka, setBuka] = useState(false);

  if (kartu && varian.length === 1) {
    const p = varian[0];
    const aktif = (p.kode || p.id) === aktifKode;
    return (
      <button
        type="button"
        onClick={() => onToggle(p)}
        aria-pressed={aktif}
        title={p.nama}
        className={cn(KARTU, aktif ? KARTU_AKTIF : KARTU_PASIF)}
      >
        <IsiKartu ikon={ikon} judul={dasar} paket={p} aktif={aktif} isiSingkat={isiSingkat} />
      </button>
    );
  }

  // Paket tanpa varian: chip biasa, klik = centang/lepas.
  if (varian.length === 1) {
    const p = varian[0];
    const aktif = (p.kode || p.id) === aktifKode;
    return (
      <button
        type="button"
        onClick={() => onToggle(p)}
        aria-pressed={aktif}
        title={`${p.nama}${isiSingkat ? ` · ${isiSingkat}` : ""}${p.tarif ? ` · Rp ${rupiah(p.tarif)}` : ""}`}
        className={cn(CHIP, aktif ? AKTIF : PASIF)}
      >
        <span className="font-semibold">{dasar}</span>
        <RingkasVarian paket={p} />
      </button>
    );
  }

  const terpilih = varian.find((p) => (p.kode || p.id) === aktifKode);
  const label = terpilih ? `${dasar} · ${labelVarian(terpilih) || "Standar"}` : dasar;

  const daftarVarian = (
    <PopoverContent align="start" className="w-80 p-1">
      <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
        {dasar} · {varian.length} varian
      </p>
      <div className="max-h-64 overflow-y-auto">
        {terpilih && kartu ? (
          <button
            type="button"
            onClick={() => {
              onToggle(terpilih);
              setBuka(false);
            }}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[12px] font-semibold text-red-700 hover:bg-red-50"
          >
            <X className="h-3.5 w-3.5" /> Lepas {terpilih.nama}
          </button>
        ) : null}
        {varian.map((p) => {
          const kunci = p.kode || p.id;
          const dipilih = kunci === aktifKode;
          return (
            <button
              key={kunci}
              type="button"
              onClick={() => {
                onPilihVarian(p);
                setBuka(false);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left",
                dipilih ? "bg-accent" : "hover:bg-muted"
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] font-medium text-foreground">
                  {p.nama}
                </span>
                <RingkasVarian paket={p} />
              </span>
              {dipilih ? <Check className="h-3.5 w-3.5 shrink-0 text-teal-600" /> : null}
            </button>
          );
        })}
      </div>
    </PopoverContent>
  );

  if (kartu) {
    return (
      <Popover open={buka} onOpenChange={setBuka}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Pilih varian ${dasar}`}
            className={cn(KARTU, terpilih ? KARTU_AKTIF : KARTU_PASIF)}
          >
            <IsiKartu
              ikon={ikon}
              judul={terpilih ? `${dasar} · ${labelVarian(terpilih) || "Standar"}` : dasar}
              paket={terpilih || varian[0]}
              aktif={!!terpilih}
              jumlahVarian={varian.length}
            />
            <ChevronDown className="absolute bottom-1.5 right-2 h-3.5 w-3.5 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        {daftarVarian}
      </Popover>
    );
  }

  return (
    <Popover open={buka} onOpenChange={setBuka}>
      <div className={cn(CHIP, "pr-1", terpilih ? AKTIF : PASIF)}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-1"
            aria-label={`Pilih varian ${dasar}`}
          >
            <span className="font-semibold">{label}</span>
            <ChevronDown className="h-3 w-3" />
          </button>
        </PopoverTrigger>
        {terpilih ? (
          <button
            type="button"
            onClick={() => onToggle(terpilih)}
            aria-label={`Lepas ${terpilih.nama}`}
            className="rounded p-0.5 hover:bg-white/20"
          >
            <X className="h-3 w-3" />
          </button>
        ) : null}
      </div>

      {daftarVarian}
    </Popover>
  );
}
