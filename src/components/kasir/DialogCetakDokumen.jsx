import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Printer } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input, num } from "@/components/common/Field";
import { hariIniJakarta, rupiah } from "@/lib/format";
import { labelBulanPeriode, labelJenisKlaim, nomorDariFormat } from "@/lib/klaim-dokumen";
import { ubahKlaimBpjsFn } from "@/lib/server-fns";

const PILIHAN = [
  {
    kunci: "sptjm",
    label: "SPTJM",
    ket: "Surat pernyataan tanggung jawab mutlak pengajuan klaim",
  },
  {
    kunci: "pernyataan",
    label: "Surat pernyataan klaim tagihan",
    ket: "Kesesuaian dokumen softcopy dengan dokumen asli",
  },
  { kunci: "kuitansi", label: "Kuitansi", ket: "Bukti penerimaan pembayaran klaim" },
];

/** Pilih dokumen klaim yang dicetak, lengkapi nomor & nominal layak, lalu cetak. */
export function DialogCetakDokumen({
  klaim,
  setting,
  urut = 1,
  onOpenChange,
  onSaved,
  onCetak,
}) {
  const simpanFn = useServerFn(ubahKlaimBpjsFn);
  const [form, setForm] = useState({
    tanggal_surat: "",
    nominal_layak: "",
    nomor_surat_pernyataan: "",
    nomor_kuitansi: "",
  });
  const [pilih, setPilih] = useState({ sptjm: true, pernyataan: true, kuitansi: false });
  const [busy, setBusy] = useState(false);

  const otomatis = useMemo(
    () => nomorDariFormat(setting?.format_nomor_surat, { urut, periode: klaim?.periode }),
    [setting?.format_nomor_surat, urut, klaim?.periode]
  );

  useEffect(() => {
    if (!klaim) return;
    setForm({
      tanggal_surat: String(klaim.tanggal_surat || "").slice(0, 10) || hariIniJakarta(),
      nominal_layak: klaim.nominal_layak ?? "",
      nomor_surat_pernyataan: klaim.nomor_surat_pernyataan || otomatis,
      nomor_kuitansi: klaim.nomor_kuitansi || otomatis,
    });
    setPilih({ sptjm: true, pernyataan: true, kuitansi: false });
  }, [klaim, otomatis]);

  const nominal = num(form.nominal_layak);
  const adaNominal = Number.isFinite(nominal) && nominal > 0;
  const fpkKosong = !klaim?.nomor_fpk;
  const adaPilihan = pilih.sptjm || pilih.pernyataan || (pilih.kuitansi && adaNominal);

  function set(kunci, nilai) {
    setForm((f) => ({ ...f, [kunci]: nilai }));
  }

  async function cetak() {
    setBusy(true);
    try {
      const isian = {
        tanggal_surat: form.tanggal_surat,
        nominal_layak: adaNominal ? nominal : null,
        nomor_surat_pernyataan: form.nomor_surat_pernyataan.trim(),
        nomor_kuitansi: form.nomor_kuitansi.trim(),
      };
      await simpanFn({
        data: { id: klaim.id, status: klaim.status || "draf", ...isian },
      });
      onSaved?.();
      onCetak?.({
        klaim: { ...klaim, ...isian },
        setting,
        dokumen: { ...pilih, kuitansi: pilih.kuitansi && adaNominal },
      });
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan dokumen klaim.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={Boolean(klaim)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Cetak dokumen klaim</DialogTitle>
          <DialogDescription>
            {labelJenisKlaim(klaim?.jenis_layanan)} · {labelBulanPeriode(klaim?.periode)} ·{" "}
            {klaim?.jumlah_pemeriksaan || 0} kasus · Rp {rupiah(klaim?.total || 0)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {fpkKosong ? (
            <div className="flex items-start gap-2 rounded border border-yellow-300 bg-yellow-50 px-2.5 py-2 text-[12px] text-yellow-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Nomor FPK belum diisi. Isi nomor FPK pada tombol <b>Ubah</b> rekap ini sebelum
                mencetak dokumen klaim.
              </span>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nomor FPK">
              <Input value={klaim?.nomor_fpk || ""} readOnly disabled />
            </Field>
            <Field label="Tanggal surat / kuitansi">
              <Input
                type="date"
                value={form.tanggal_surat}
                onChange={(e) => set("tanggal_surat", e.target.value)}
              />
            </Field>
            <Field
              label="Nominal layak hasil verifikasi (Rp)"
              hint="Dipakai pada kuitansi. Bila kosong, kuitansi tidak dapat dicetak."
            >
              <Input
                type="number"
                min="0"
                step="any"
                value={form.nominal_layak ?? ""}
                onChange={(e) => set("nominal_layak", e.target.value)}
              />
            </Field>
            <Field label="Nomor kuitansi" hint="Otomatis dari format nomor surat, bisa diedit.">
              <Input
                value={form.nomor_kuitansi}
                maxLength={120}
                onChange={(e) => set("nomor_kuitansi", e.target.value)}
              />
            </Field>
            <Field label="Nomor surat pernyataan" className="sm:col-span-2">
              <Input
                value={form.nomor_surat_pernyataan}
                maxLength={120}
                onChange={(e) => set("nomor_surat_pernyataan", e.target.value)}
              />
            </Field>
          </div>

          <div className="space-y-1.5">
            {PILIHAN.map((p) => {
              const khususKuitansi = p.kunci === "kuitansi";
              return (
                <label
                  key={p.kunci}
                  className="flex items-start gap-2 rounded border border-border px-2.5 py-1.5"
                >
                  <Checkbox
                    className="mt-0.5"
                    checked={pilih[p.kunci]}
                    disabled={khususKuitansi && !adaNominal}
                    onCheckedChange={(v) => setPilih((s) => ({ ...s, [p.kunci]: Boolean(v) }))}
                  />
                  <span className="min-w-0">
                    <span className="block text-[12px] font-semibold text-foreground">
                      {p.label}
                    </span>
                    <span className="block text-[11px] leading-snug text-muted-foreground">
                      {p.ket}
                      {khususKuitansi && !adaNominal
                        ? " — isi nominal layak hasil verifikasi dulu"
                        : ""}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={cetak} disabled={busy || fpkKosong || !adaPilihan}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
            Cetak
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}