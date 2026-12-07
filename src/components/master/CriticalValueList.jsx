import { Pencil, Plus } from "lucide-react";
import { KonfirmasiHapus } from "@/components/common/KonfirmasiHapus";
import { angka } from "@/lib/format";
import { Button } from "@/components/ui/button";

function umur(min, max) {
  const a = min ?? 0;
  const b = max;
  if (b === null || b === undefined) return `${a}+ hari`;
  return `${a}–${b} hari`;
}

function batas(op, nilai, satuan) {
  if (nilai === null || nilai === undefined) return "—";
  return `${op || ""} ${angka(nilai)} ${satuan || ""}`.trim();
}

export function CriticalValueList({ rows, bolehUbah, onTambah, onEdit, onHapus }) {
  return (
    <section className="rounded border border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div>
          <h2 className="text-[13px] font-semibold text-foreground">Nilai kritis</h2>
          <p className="text-[11px] text-muted-foreground">
            {rows.length} baris · wajib dilaporkan segera
          </p>
        </div>
        {bolehUbah ? (
          <Button size="sm" className="h-8 gap-1.5 text-[12px]" onClick={onTambah}>
            <Plus className="h-3.5 w-3.5" />
            Tambah
          </Button>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <div className="px-3 py-6 text-center">
          <p className="text-[13px] font-medium text-foreground">Belum ada nilai kritis</p>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Masukkan batas nilai kritis dari SK Kepala Dinas Kesehatan.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2 font-semibold">Umur</th>
                <th className="px-3 py-2 font-semibold">Batas bawah</th>
                <th className="px-3 py-2 font-semibold">Batas atas</th>
                <th className="px-3 py-2 font-semibold">Kualitatif</th>
                <th className="px-3 py-2 font-semibold">Sumber</th>
                <th className="px-3 py-2 font-semibold">Dasar perubahan</th>
                {bolehUbah ? <th className="px-3 py-2" /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="bg-card">
                  <td className="tnum border-t border-border px-3 py-2">
                    {umur(r.umur_min_hari, r.umur_max_hari)}
                  </td>
                  <td className="tnum border-t border-border px-3 py-2">
                    {batas(r.op_bawah, r.kritis_bawah, r.satuan)}
                  </td>
                  <td className="tnum border-t border-border px-3 py-2">
                    {batas(r.op_atas, r.kritis_atas, r.satuan)}
                  </td>
                  <td className="border-t border-border px-3 py-2">
                    {r.nilai_kualitatif || "—"}
                  </td>
                  <td className="border-t border-border px-3 py-2 text-[12px] text-muted-foreground">
                    {r.sumber || "—"}
                  </td>
                  <td className="border-t border-border px-3 py-2 text-[12px] text-muted-foreground">
                    {r.dasar_perubahan || "—"}
                  </td>
                  {bolehUbah ? (
                    <td className="border-t border-border px-3 py-2">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(r)}
                          className="inline-flex h-7 items-center gap-1 rounded border border-border px-2 text-[11px] font-semibold hover:bg-muted"
                        >
                          <Pencil className="h-3 w-3" />
                          Ubah
                        </button>
                        <KonfirmasiHapus
                          onConfirm={() => onHapus(r)}
                          judul="Tandai nilai kritis terhapus?"
                          label=""
                        />
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}