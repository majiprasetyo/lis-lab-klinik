import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Loader2, Plus } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/common/Field";
import { StatusBadge } from "@/components/common/StatusBadge";
import { KonfirmasiHapus } from "@/components/common/KonfirmasiHapus";
import ChipBaris from "@/components/quicktext/ChipBaris";
import { labelModulQuickText, terapkanChip } from "@/lib/quicktext";
import { simpanData } from "@/lib/server-fns";

/** Kelola chip satu field: mode, tambah/ubah/urut/nonaktifkan, pratinjau. */
export default function QuickTextKelolaSheet({ open, onOpenChange, field, chips = [], onSaved }) {
  const simpan = useServerFn(simpanData);
  const [mode, setMode] = useState("ganti");
  const [baru, setBaru] = useState("");
  const [pratinjau, setPratinjau] = useState("");
  const [sibuk, setSibuk] = useState("");

  useEffect(() => {
    if (!open || !field) return;
    setMode(field.mode === "tambah" ? "tambah" : "ganti");
    setBaru("");
    setPratinjau("");
  }, [open, field]);

  const daftar = useMemo(
    () => [...chips].sort((a, b) => (Number(a.urutan) || 99) - (Number(b.urutan) || 99)),
    [chips]
  );
  const teksAktif = daftar.filter((c) => c.aktif !== false).map((c) => c.teks);

  async function simpanChip(payload, aksi = "update", id) {
    return simpan({
      data: { tabel: "QuickText", aksi, id: id ?? field?.id, data: payload },
    });
  }

  async function gantiMode(next) {
    setMode(next);
    setSibuk("mode");
    try {
      await simpan({
        data: { tabel: "QuickTextField", aksi: "update", id: field.id, data: { mode: next } },
      });
      toast.success(next === "tambah" ? "Chip menambahkan ke isi" : "Chip mengganti isi");
      onSaved?.();
    } catch (err) {
      toast.error(err?.message || "Gagal mengubah mode");
    } finally {
      setSibuk("");
    }
  }

  async function tambah() {
    const teks = baru.trim();
    if (!teks) return;
    setSibuk("tambah");
    try {
      await simpanChip(
        { kategori: field.kunci, teks, urutan: daftar.length + 1, aktif: true },
        "create"
      );
      setBaru("");
      toast.success("Chip ditambahkan");
      onSaved?.();
    } catch (err) {
      toast.error(err?.message || "Gagal menambah chip");
    } finally {
      setSibuk("");
    }
  }

  async function ubah(c, patch) {
    setSibuk(c.id);
    try {
      await simpanChip(patch, "update", c.id);
      onSaved?.();
    } catch (err) {
      toast.error(err?.message || "Gagal mengubah chip");
    } finally {
      setSibuk("");
    }
  }

  async function hapus(c) {
    setSibuk(c.id);
    try {
      await simpanChip({}, "delete", c.id);
      toast.success("Chip ditandai terhapus");
      onSaved?.();
    } catch (err) {
      toast.error(err?.message || "Gagal menghapus chip");
    } finally {
      setSibuk("");
    }
  }

  async function geser(i, arah) {
    const j = i + arah;
    if (j < 0 || j >= daftar.length) return;
    const urut = [...daftar];
    [urut[i], urut[j]] = [urut[j], urut[i]];
    setSibuk("urut");
    try {
      for (let k = 0; k < urut.length; k += 1) {
        if (Number(urut[k].urutan) === k + 1) continue;
        await simpanChip({ urutan: k + 1 }, "update", urut[k].id);
      }
      onSaved?.();
    } catch (err) {
      toast.error(err?.message || "Gagal mengubah urutan");
    } finally {
      setSibuk("");
    }
  }

  if (!field) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[480px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">{field.label}</SheetTitle>
          <p className="text-[11px] text-muted-foreground">
            {labelModulQuickText(field.modul)} · <span className="font-mono">{field.kunci}</span>
          </p>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          <Field label="Mode chip" hint="Ganti = klik chip menimpa isi; Tambah = menyisipkan ke isi.">
            <Select value={mode} onChange={(e) => gantiMode(e.target.value)} disabled={sibuk === "mode"}>
              <option value="ganti">Ganti isi</option>
              <option value="tambah">Tambah ke isi</option>
            </Select>
          </Field>

          <div className="rounded border border-border">
            <p className="border-b border-border bg-muted/40 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Chip · {daftar.length}
            </p>
            {daftar.length ? (
              <ul className="divide-y divide-border">
                {daftar.map((c, i) => (
                  <li key={c.id} className="flex items-center gap-1.5 px-2 py-1.5">
                    <span className="w-5 shrink-0 text-right text-[11px] text-muted-foreground">
                      {i + 1}
                    </span>
                    <Input
                      defaultValue={c.teks}
                      onBlur={(e) => {
                        const teks = e.target.value.trim();
                        if (teks && teks !== c.teks) ubah(c, { teks });
                      }}
                      className="h-7 flex-1 text-[12px]"
                    />
                    <button
                      type="button"
                      title={c.aktif === false ? "Aktifkan" : "Nonaktifkan"}
                      onClick={() => ubah(c, { aktif: c.aktif === false })}
                      className="shrink-0"
                    >
                      <StatusBadge tone={c.aktif === false ? "gray" : "green"}>
                        {c.aktif === false ? "Nonaktif" : "Aktif"}
                      </StatusBadge>
                    </button>
                    <button
                      type="button"
                      title="Naikkan"
                      onClick={() => geser(i, -1)}
                      disabled={i === 0 || sibuk !== ""}
                      className="rounded border border-border p-0.5 disabled:opacity-40"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Turunkan"
                      onClick={() => geser(i, 1)}
                      disabled={i === daftar.length - 1 || sibuk !== ""}
                      className="rounded border border-border p-0.5 disabled:opacity-40"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <KonfirmasiHapus
                      judul="Tandai chip terhapus?"
                      deskripsi={`"${c.teks}" tidak lagi tampil di formulir.`}
                      onConfirm={() => hapus(c)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-2.5 py-3 text-[12px] text-muted-foreground">
                Belum ada chip — isian tampil seperti input biasa.
              </p>
            )}
          </div>

          <div className="flex items-end gap-1.5">
            <Field label="Tambah chip" className="flex-1">
              <Input
                value={baru}
                onChange={(e) => setBaru(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    tambah();
                  }
                }}
                placeholder="Contoh: Tidak ada"
              />
            </Field>
            <Button onClick={tambah} disabled={sibuk === "tambah"} className="gap-1.5">
              {sibuk === "tambah" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Tambah
            </Button>
          </div>

          <div className="rounded border border-dashed border-border bg-muted/40 px-2.5 py-2">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Pratinjau
            </p>
            <ChipBaris
              chips={teksAktif}
              value={pratinjau}
              multiline
              onPick={(teks) => setPratinjau((v) => terapkanChip(v, teks, mode, true))}
            />
            <p className="mt-1 whitespace-pre-wrap text-[11px] text-foreground">
              {pratinjau || "— klik chip untuk melihat hasilnya —"}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-border px-4 py-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}