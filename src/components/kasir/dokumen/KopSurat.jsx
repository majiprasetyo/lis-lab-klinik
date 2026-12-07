/** Kop surat laboratorium untuk dokumen cetak A4. */
export function KopSurat({ setting, logoUrl }) {
  return (
    <div className="flex items-start gap-3 border-b-2 border-black pb-1.5">
      {logoUrl ? <img src={logoUrl} alt="Logo" className="h-12 w-12 object-contain" /> : null}
      <div className="min-w-0 flex-1 text-center">
        <p className="text-[11px] font-bold uppercase leading-tight">
          {setting?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA"}
        </p>
        <p className="text-[11px] font-semibold uppercase leading-tight">
          {setting?.kop_2 || "DINAS KESEHATAN"}
        </p>
        <p className="text-[10px] font-semibold uppercase leading-tight">
          {setting?.kop_3 || "UPTD LABORATORIUM KESEHATAN"}
        </p>
        <p className="text-[8px] leading-tight">{setting?.alamat || ""}</p>
        <p className="text-[8px] leading-tight">{setting?.telepon || ""}</p>
      </div>
    </div>
  );
}