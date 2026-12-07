import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cariIhsMassalFn } from "@/lib/server-fns";

/**
 * Cari ID IHS untuk banyak staff sekaligus (bertahap 10 NIK, ada jeda di server).
 * Yang tidak ditemukan atau ganda tidak disimpan.
 */
export function TombolCariIhsMassal({ calon, onDone }) {
  const cari = useServerFn(cariIhsMassalFn);
  const [busy, setBusy] = useState(false);
  const [progres, setProgres] = useState({ selesai: 0, total: 0 });

  async function mulai() {
    setBusy(true);
    const total = calon.length;
    const ringkas = { ditemukan: 0, tidak: 0, ganda: [], gagal: 0 };
    setProgres({ selesai: 0, total });
    try {
      for (let i = 0; i < calon.length; i += 10) {
        const ids = calon.slice(i, i + 10).map((s) => s.id);
        const h = await cari({ data: { jenis: "practitioner", ids } });
        ringkas.ditemukan += h.ditemukan.length;
        ringkas.tidak += h.tidak_ditemukan.length;
        ringkas.gagal += h.gagal.length;
        ringkas.ganda.push(...h.ganda);
        setProgres({ selesai: Math.min(i + ids.length, total), total });
      }
      toast.success(
        `Selesai: ${ringkas.ditemukan} ID ditemukan, ${ringkas.tidak} tidak ditemukan, ${ringkas.gagal} gagal.`
      );
      if (ringkas.ganda.length) {
        toast.warning(
          `Lebih dari satu hasil (tidak disimpan): ${ringkas.ganda
            .map((g) => g.nama || g.id)
            .slice(0, 5)
            .join(", ")}`
        );
      }
    } catch (err) {
      toast.error(err?.message || "Pencarian ID IHS gagal");
    } finally {
      setBusy(false);
      setProgres({ selesai: 0, total: 0 });
      onDone?.();
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className="h-8 gap-1.5 text-[12px]"
      disabled={busy || !calon.length}
      title={
        calon.length
          ? "Cari ID IHS untuk staff yang punya NIK tetapi belum punya IHS Practitioner ID"
          : "Semua staff yang punya NIK sudah memiliki ID IHS"
      }
      onClick={mulai}
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
      {busy
        ? `Mencari ${progres.selesai}/${progres.total}…`
        : `Cari ID SATUSEHAT semua pegawai (${calon.length})`}
    </Button>
  );
}