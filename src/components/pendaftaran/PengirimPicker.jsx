import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Input } from "@/components/common/Field";
import { FASYANKES, kunciFaskes } from "@/lib/fasyankes";
import { daftarKontakFaskesFn } from "@/lib/server-fns";

/**
 * Isian nama pengirim: pilih dari daftar fasyankes Purwakarta (telepon terisi otomatis)
 * atau ketik manual bila pengirim tidak ada di daftar. Nomor yang tampil adalah nomor
 * terbaru — koreksi nomor oleh petugas menimpa nomor awal dari daftar (Maps).
 */
export function PengirimPicker({
  form,
  set,
  fieldNama = "pengirim_nama",
  fieldTelp = "pengirim_telp",
  label = "Nama pengirim",
  hint = "Pilih fasyankes dari daftar (nomor telepon terisi otomatis) atau ketik manual bila tidak ada.",
  placeholder = "Ketik nama dokter / fasyankes, atau pilih dari daftar",
}) {
  const [buka, setBuka] = useState(false);
  const [kontak, setKontak] = useState({});
  const muatKontak = useServerFn(daftarKontakFaskesFn);
  const kata = String(form[fieldNama] || "").trim().toLowerCase();

  // Nomor terbaru per faskes dimuat sekali saat form dibuka.
  useEffect(() => {
    let batal = false;
    muatKontak()
      .then((rows) => {
        if (batal) return;
        setKontak(Object.fromEntries((rows || []).map((r) => [r.kunci, r])));
      })
      .catch(() => {});
    return () => {
      batal = true;
    };
  }, [muatKontak]);

  /** Nomor terbaru: koreksi petugas bila ada, jika tidak nomor daftar. */
  function telpTerbaru(nama, telpDaftar) {
    return kontak[kunciFaskes(nama)]?.telp || telpDaftar;
  }

  const daftar = useMemo(() => {
    const cocok = kata
      ? FASYANKES.filter(([nama, , kategori]) =>
          `${nama} ${kategori}`.toLowerCase().includes(kata)
        )
      : FASYANKES;
    return cocok.slice(0, 8).map(([nama, telepon, kategori]) => ({
      nama,
      telepon: telpTerbaru(nama, telepon),
      kategori,
      diubah: Boolean(kontak[kunciFaskes(nama)]),
    }));
  }, [kata, kontak]);

  function pilih(item) {
    set(fieldNama, item.nama);
    if (item.telepon) set(fieldTelp, item.telepon);
    setBuka(false);
  }

  return (
    <div className="relative">
      <span className="mb-1 block text-[12px] font-semibold text-foreground">
        {label}
        <span className="ml-0.5 text-red-600">*</span>
      </span>
      <Input
        value={form[fieldNama]}
        onChange={(e) => {
          set(fieldNama, e.target.value);
          setBuka(true);
        }}
        onFocus={() => setBuka(true)}
        onBlur={() => setTimeout(() => setBuka(false), 120)}
        placeholder={placeholder}
      />
      {buka && daftar.length ? (
        <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded border border-border bg-white shadow-lg">
          {daftar.map((item) => (
            <button
              key={`${item.nama}-${item.telepon}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                pilih(item);
              }}
              className="flex w-full items-start justify-between gap-2 border-b border-border/60 px-2 py-1.5 text-left last:border-0 hover:bg-accent"
            >
              <span className="min-w-0">
                <span className="block truncate text-[12px] font-medium text-foreground">
                  {item.nama}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {item.kategori}
                </span>
              </span>
              {item.telepon ? (
                <span className="shrink-0 text-right">
                  <span className="tnum block text-[11px] text-muted-foreground">
                    {item.telepon}
                  </span>
                  {item.diubah ? (
                    <span className="block text-[10px] font-semibold text-teal-700">
                      nomor terbaru
                    </span>
                  ) : null}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
      <span className="mt-1 block text-[11px] leading-snug text-muted-foreground">{hint}</span>
    </div>
  );
}