import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { KeyRound, Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, num } from "@/components/common/Field";
import { PilihAlat } from "@/components/common/PilihAlat";
import { daftarAktif } from "@/lib/lab-api";
import { kunciLotQcFn, simpanBahanQcFn } from "@/lib/server-fns";
import { LEVEL_QC, metaLot } from "@/lib/qc";

const KOSONG = {
  nama_bahan: "",
  produsen: "",
  level: "1",
  lot: "",
  tgl_kedaluwarsa: "",
  test_kode: "",
  alat: "",
  mean_target: "",
  sd_target: "",
};

export function FormBahanQc({
  open,
  onOpenChange,
  bahan,
  tests = [],
  jumlahRun = 0,
  bolehKunci = false,
  onSaved,
}) {
  const simpan = useServerFn(simpanBahanQcFn);
  const kunci = useServerFn(kunciLotQcFn);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);
  const [mengunci, setMengunci] = useState(false);
  const [alatList, setAlatList] = useState([]);

  useEffect(() => {
    if (!open) return;
    daftarAktif("Instrument", { status: "aktif" }, { sort: "nama_alat", limit: 500 })
      .then(setAlatList)
      .catch(() => setAlatList([]));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setForm(
      bahan
        ? {
            ...KOSONG,
            ...bahan,
            mean_target: bahan.mean_target ?? "",
            sd_target: bahan.sd_target ?? "",
            tgl_kedaluwarsa: bahan.tgl_kedaluwarsa || "",
          }
        : KOSONG
    );
  }, [open, bahan]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function kirim() {
    if (!form.test_kode) {
      toast.error("Pemeriksaan wajib dipilih");
      return;
    }
    const mean = num(form.mean_target);
    const sd = num(form.sd_target);
    if (mean === null || sd === null || sd <= 0) {
      toast.error("Mean dan SD target wajib diisi, SD harus lebih dari 0");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          id: bahan?.id,
          nama_bahan: form.nama_bahan.trim(),
          produsen: form.produsen.trim(),
          level: form.level,
          lot: form.lot.trim(),
          tgl_kedaluwarsa: form.tgl_kedaluwarsa || null,
          test_kode: form.test_kode,
          alat: form.alat.trim(),
          mean_target: mean,
          sd_target: sd,
        },
      });
      toast.success(bahan ? "Bahan kontrol diperbarui" : "Bahan kontrol ditambahkan (baseline)");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan bahan kontrol");
    } finally {
      setSaving(false);
    }
  }

  async function kunciLot() {
    setMengunci(true);
    try {
      await kunci({ data: { id: bahan.id } });
      toast.success("Lot dikunci — evaluasi memakai mean/SD laboratorium");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal mengunci lot");
    } finally {
      setMengunci(false);
    }
  }

  const status = metaLot(bahan?.status_lot);
  const bisaKunci = bahan && bahan.status_lot === "baseline" && bolehKunci && jumlahRun >= 20;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[440px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {bahan ? "Ubah bahan kontrol" : "Tambah bahan kontrol"}
          </SheetTitle>
          {bahan ? (
            <p className="text-[11px] text-muted-foreground">
              Lot {bahan.lot} · status {status.label} · {jumlahRun} run
              {bahan.status_lot === "baseline" ? " (minimal 20 run untuk dikunci)" : ""}
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Lot baru dimulai pada status baseline; evaluasi memakai mean/SD target insert.
            </p>
          )}
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <Field label="Nama bahan kontrol" required>
            <Input
              value={form.nama_bahan}
              maxLength={160}
              onChange={(e) => set("nama_bahan", e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Produsen">
              <Input value={form.produsen} onChange={(e) => set("produsen", e.target.value)} />
            </Field>
            <Field label="Level" required>
              <Select value={form.level} onChange={(e) => set("level", e.target.value)}>
                {LEVEL_QC.map((l) => (
                  <option key={l} value={l}>
                    Level {l}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Pemeriksaan" required hint="Hanya pemeriksaan numerik">
            <Select
              value={form.test_kode}
              onChange={(e) => {
                const kode = e.target.value;
                const t = tests.find((x) => x.kode === kode);
                setForm((f) => ({ ...f, test_kode: kode, alat: f.alat || t?.alat || "" }));
              }}
            >
              <option value="">— Pilih pemeriksaan —</option>
              {tests.map((t) => (
                <option key={t.kode} value={t.kode}>
                  {t.kode} · {t.nama}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Nomor lot" required>
              <Input value={form.lot} onChange={(e) => set("lot", e.target.value)} />
            </Field>
            <Field label="Kedaluwarsa">
              <Input
                type="date"
                value={form.tgl_kedaluwarsa}
                onChange={(e) => set("tgl_kedaluwarsa", e.target.value)}
              />
            </Field>
          </div>

          <Field label="Alat / analyzer" hint="Pilih dari inventaris alat aktif.">
            <PilihAlat
              value={form.alat}
              onChange={(v) => set("alat", v)}
              instruments={alatList}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Mean target" required hint="Dari insert/package">
              <Input
                type="number"
                step="any"
                value={form.mean_target}
                onChange={(e) => set("mean_target", e.target.value)}
              />
            </Field>
            <Field label="SD target" required>
              <Input
                type="number"
                step="any"
                value={form.sd_target}
                onChange={(e) => set("sd_target", e.target.value)}
              />
            </Field>
          </div>

          {bahan ? (
            <div className="rounded border border-border bg-muted/40 p-2.5 text-[11px]">
              <p className="font-semibold text-foreground">Statistik laboratorium</p>
              <p className="text-muted-foreground">
                Mean {bahan.mean_lab ?? "—"} · SD {bahan.sd_lab ?? "—"} ·{" "}
                {bahan.status_lot === "aktif"
                  ? "evaluasi memakai mean/SD laboratorium"
                  : "evaluasi memakai mean/SD target"}
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-border p-3">
          {bisaKunci ? (
            <Button
              variant="outline"
              size="sm"
              className="mr-auto gap-1.5"
              disabled={mengunci}
              onClick={kunciLot}
            >
              {mengunci ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )}
              Kunci lot (aktif)
            </Button>
          ) : null}
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" onClick={kirim} disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Simpan
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}