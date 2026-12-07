import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Stethoscope } from "lucide-react";
import { simpanData } from "@/lib/server-fns";

/** Pemilihan dokter penanggung jawab order (dipakai SATUSEHAT sebagai Encounter.participant). */
export function DokterPjBar({ order, dokter = [], boleh, onSaved }) {
  const simpan = useServerFn(simpanData);
  const [nilai, setNilai] = useState(order.dokter_pj_staff_id || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNilai(order.dokter_pj_staff_id || "");
  }, [order.dokter_pj_staff_id]);

  async function ubah(v) {
    const lama = nilai;
    setNilai(v);
    setSaving(true);
    try {
      await simpan({
        data: {
          tabel: "Order",
          aksi: "update",
          id: order.id,
          data: { dokter_pj_staff_id: v },
          dasar_perubahan: "Penetapan dokter penanggung jawab",
        },
      });
      toast.success("Dokter penanggung jawab disimpan");
      onSaved?.();
    } catch (err) {
      setNilai(lama);
      toast.error(err?.message || "Gagal menyimpan dokter penanggung jawab");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded border border-border bg-card px-3 py-2">
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Stethoscope className="h-3.5 w-3.5" />
        Dokter penanggung jawab
      </span>
      <select
        className="h-8 max-w-[280px] rounded border border-input bg-white px-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted"
        value={nilai}
        disabled={!boleh || saving}
        onChange={(e) => ubah(e.target.value)}
      >
        <option value="">— Belum dipilih —</option>
        {dokter.map((d) => (
          <option key={d.id} value={d.id}>
            {d.nama}
            {d.no_str ? ` · STR ${d.no_str}` : ""}
          </option>
        ))}
      </select>
      {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /> : null}
      <span className="text-[11px] text-muted-foreground">
        Wajib untuk pengiriman SATUSEHAT
      </span>
    </div>
  );
}