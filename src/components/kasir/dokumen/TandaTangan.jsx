import { formatTanggal } from "@/lib/format";

/** Blok tanda tangan pimpinan pada dokumen klaim. */
export function TandaTangan({ kota, tanggal, jabatan, nama, meterai = true }) {
  return (
    <div className="mt-4 flex justify-end">
      <div className="w-[70mm] text-center">
        <p>
          {kota || "Purwakarta"}, {tanggal ? formatTanggal(tanggal) : "…………"}
        </p>
        <p>{jabatan || ""}</p>
        {meterai ? (
          <div className="my-1 flex h-[16mm] items-center justify-center">
            <div className="flex h-[14mm] w-[24mm] items-center justify-center border border-black text-center text-[7px] leading-tight">
              Meterai
              <br />
              Rp10.000
            </div>
          </div>
        ) : (
          <div className="h-[18mm]" />
        )}
        <p className="font-semibold underline">{nama || "………………………………"}</p>
      </div>
    </div>
  );
}