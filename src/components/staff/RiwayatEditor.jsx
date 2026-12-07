import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Field, Input, Textarea } from "@/components/common/Field";
import { BerkasField, BukaBerkas } from "@/components/staff/BerkasField";
import { formatTanggal } from "@/lib/format";

/**
 * Daftar riwayat yang dapat ditambah/diubah/dihapus (disimpan oleh pemanggil).
 * fields: [{ key, label, type: "text"|"date"|"number"|"textarea"|"file", required }]
 */
export function RiwayatEditor({
  judul,
  deskripsi,
  rows = [],
  fields,
  onChange,
  boleh = true,
  bolehBerkas = true,
  kosongTeks = "Belum ada data",
}) {
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(-1);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const awal = {};
    fields.forEach((f) => {
      awal[f.key] = idx >= 0 ? rows[idx]?.[f.key] ?? "" : "";
      if (f.type === "file") {
        awal[`${f.key}_nama`] = idx >= 0 ? rows[idx]?.[`${f.key}_nama`] ?? "" : "";
      }
    });
    setForm(awal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, idx]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function bukaTambah() {
    setIdx(-1);
    setOpen(true);
  }

  function bukaUbah(i) {
    setIdx(i);
    setOpen(true);
  }

  function simpan() {
    const kurang = fields.find(
      (f) => f.required && f.type !== "file" && !String(form[f.key] ?? "").trim()
    );
    if (kurang) return;
    setSaving(true);
    try {
      const baris = { ...form };
      const next =
        idx >= 0 ? rows.map((r, i) => (i === idx ? { ...r, ...baris } : r)) : [...rows, baris];
      onChange(next);
      setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  function hapus(i) {
    onChange(rows.filter((_, j) => j !== i));
  }

  return (
    <Panel
      title={judul}
      description={deskripsi}
      actions={
        boleh ? (
          <Button size="sm" className="h-7 gap-1 text-[11px]" onClick={bukaTambah}>
            <Plus className="h-3 w-3" />
            Tambah
          </Button>
        ) : null
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-[12px]">
          <thead>
            <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              {fields.map((f) => (
                <th key={f.key} className="px-2 py-1 font-semibold">
                  {f.label}
                </th>
              ))}
              {boleh ? <th className="w-24 px-2 py-1" /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={fields.length + (boleh ? 1 : 0)}
                  className="px-2 py-3 text-center text-[12px] text-muted-foreground"
                >
                  {kosongTeks}
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr key={i} className="border-b border-border align-top last:border-0">
                  {fields.map((f) => (
                    <td key={f.key} className="px-2 py-1.5">
                      {f.type === "file" ? (
                        bolehBerkas ? (
                          <BukaBerkas value={r[f.key]} nama={r[`${f.key}_nama`]} />
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            {r[f.key] ? "Privat" : "—"}
                          </span>
                        )
                      ) : f.type === "date" ? (
                        formatTanggal(r[f.key])
                      ) : (
                        String(r[f.key] ?? "") || "—"
                      )}
                    </td>
                  ))}
                  {boleh ? (
                    <td className="px-2 py-1.5">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => bukaUbah(i)}
                          className="rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold hover:bg-muted"
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => hapus(i)}
                          className="rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold text-red-600 hover:bg-muted"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="flex w-full flex-col p-0 sm:max-w-[400px]">
          <SheetHeader className="border-b border-border px-4 py-3">
            <SheetTitle className="text-[15px]">
              {idx >= 0 ? "Ubah" : "Tambah"} {judul.toLowerCase()}
            </SheetTitle>
          </SheetHeader>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {fields.map((f) =>
              f.type === "file" ? (
                <BerkasField
                  key={f.key}
                  label={f.label}
                  value={form[f.key] || ""}
                  nama={form[`${f.key}_nama`] || ""}
                  hint="Disimpan privat di dalam aplikasi."
                  onChange={({ berkas, nama }) =>
                    setForm((s) => ({ ...s, [f.key]: berkas, [`${f.key}_nama`]: nama }))
                  }
                />
              ) : (
                <Field key={f.key} label={f.label} required={f.required}>
                  {f.type === "textarea" ? (
                    <Textarea
                      rows={2}
                      value={form[f.key] || ""}
                      onChange={(e) => set(f.key, e.target.value)}
                    />
                  ) : (
                    <Input
                      type={f.type === "date" ? "date" : f.type === "number" ? "number" : "text"}
                      value={form[f.key] || ""}
                      onChange={(e) => set(f.key, e.target.value)}
                    />
                  )}
                </Field>
              )
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-border p-3">
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button size="sm" onClick={simpan} disabled={saving}>
              Simpan
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </Panel>
  );
}