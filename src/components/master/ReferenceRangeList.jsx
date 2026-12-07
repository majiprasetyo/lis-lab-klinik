import { Pencil, Plus } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { KonfirmasiHapus } from "@/components/common/KonfirmasiHapus";
import { angka } from "@/lib/format";
import { Button } from "@/components/ui/button";

function belumDitetapkan(row) {
  return String(row.teks_rujukan || "").toLowerCase().includes("(belum ditetapkan)");
}

function umur(min, max) {
  const a = min ?? 0;
  const b = max;
  if (b === null || b === undefined) return `${a}+ hari`;
  return `${a}–${b} hari`;
}

export function ReferenceRangeList({ rows, bolehUbah, onTambah, onEdit, onHapus }) {
  return (
    <section className="rounded border border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div>
          <h2 className="text-[13px] font-semibold text-foreground">Nilai rujukan</h2>
          <p className="text-[11px] text-muted-foreground">
            {rows.length} rentang · sumber SK Kadinkes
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
          <p className="text-[13px] font-medium text-foreground">Belum ada nilai rujukan</p>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Masukkan rentang rujukan dari SK Kepala Dinas Kesehatan.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2 font-semibold">Jenis kelamin</th>
                <th className="px-3 py-2 font-semibold">Umur</th>
                <th className="px-3 py-2 font-semibold">Rentang</th>
                <th className="px-3 py-2 font-semibold">Teks rujukan</th>
                <th className="px-3 py-2 font-semibold">Sumber</th>
                <th className="px-3 py-2 font-semibold">Dasar perubahan</th>
                {bolehUbah ? <th className="px-3 py-2" /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const warn = belumDitetapkan(r);
                return (
                  <tr
                    key={r.id}
                    className={warn ? "bg-yellow-50" : "bg-card"}
                  >
                    <td className="border-t border-border px-3 py-2">
                      <StatusBadge tone={r.jenis_kelamin === "L" ? "blue" : r.jenis_kelamin === "P" ? "gray" : "teal"}>
                        {r.jenis_kelamin === "semua" ? "Semua" : r.jenis_kelamin || "—"}
                      </StatusBadge>
                    </td>
                    <td className="tnum border-t border-border px-3 py-2">
                      {umur(r.umur_min_hari, r.umur_max_hari)}
                    </td>
                    <td className="tnum border-t border-border px-3 py-2">
                      {r.nilai_bawah !== null && r.nilai_bawah !== undefined
                        ? `${angka(r.nilai_bawah)} – ${angka(r.nilai_atas)} ${r.satuan || ""}`
                        : "—"}
                    </td>
                    <td className="border-t border-border px-3 py-2">
                      {warn ? (
                        <span className="rounded bg-yellow-200 px-1.5 py-0.5 text-[11px] font-semibold text-yellow-900">
                          {r.teks_rujukan}
                        </span>
                      ) : (
                        r.teks_rujukan || "—"
                      )}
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
                            judul="Tandai nilai rujukan terhapus?"
                            label=""
                          />
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}