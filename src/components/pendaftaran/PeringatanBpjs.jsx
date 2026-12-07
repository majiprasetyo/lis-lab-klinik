import { AlertTriangle } from "lucide-react";

/** Peringatan frekuensi & jaminan BPJS — hanya informasi, order tetap bisa dilanjutkan. */
export function PeringatanBpjs({ peringatan = [] }) {
  if (!peringatan.length) return null;

  return (
    <div className="rounded border border-yellow-300 bg-yellow-50 p-2.5">
      <p className="flex items-center gap-1.5 text-[12px] font-semibold text-yellow-900">
        <AlertTriangle className="h-3.5 w-3.5" />
        Perhatian klaim BPJS non kapitasi
      </p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[11px] leading-snug text-yellow-900">
        {peringatan.map((p) => (
          <li key={`${p.kode}-${p.jenis}`}>{p.pesan}</li>
        ))}
      </ul>
      <p className="mt-1 text-[11px] text-yellow-800">
        Peringatan hanya informasi — petugas tetap boleh melanjutkan order.
      </p>
    </div>
  );
}