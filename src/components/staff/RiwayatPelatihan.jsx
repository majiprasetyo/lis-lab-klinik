import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Plus } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { BerkasField, BukaBerkas } from "@/components/staff/BerkasField";
import { base44 } from "@/api/base44Client";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal } from "@/lib/format";
import { simpanData, simpanTrainingFn } from "@/lib/server-fns";

export const JENIS_TRAINING = [
  { value: "orientasi", label: "Orientasi", tone: "blue" },
  { value: "pelatihan_internal", label: "Pelatihan internal", tone: "teal" },
  { value: "pelatihan_eksternal", label: "Pelatihan eksternal", tone: "purple" },
  { value: "seminar", label: "Seminar", tone: "yellow" },
  { value: "pkb", label: "PKB", tone: "green" },
];

const KOSONG = {
  jenis: "pelatihan_internal",
  judul: "",
  penyelenggara: "",
  tanggal_mulai: "",
  tanggal_selesai: "",
  jumlah_jam: "",
  sertifikat: "",
  sertifikat_nama: "",
  catatan: "",
};

function labelJenis(v) {
  return JENIS_TRAINING.find((j) => j.value === v)?.label || "—";
}

/** Riwayat orientasi & pelatihan staf beserta total jam per tahun. */
export function RiwayatPelatihan({ staff, boleh = true, bolehBerkas = true }) {
  const simpan = useServerFn(simpanTrainingFn);
  const simpanUmum = useServerFn(simpanData);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);

  const muat = useCallback(async () => {
    if (!staff?.id) return;
    setLoading(true);
    try {
      setRows(
        await daftarAktif(
          "Training",
          { staff_id: staff.id },
          { sort: "-tanggal_mulai", limit: 300 }
        )
      );
    } finally {
      setLoading(false);
    }
  }, [staff?.id]);

  useEffect(() => {
    muat();
  }, [muat]);

  useEffect(() => {
    if (!open) return;
    setForm(
      edit
        ? {
            ...KOSONG,
            ...edit,
            tanggal_mulai: edit.tanggal_mulai || "",
            tanggal_selesai: edit.tanggal_selesai || "",
            jumlah_jam: edit.jumlah_jam ?? "",
          }
        : KOSONG
    );
  }, [open, edit]);

  const perTahun = useMemo(() => {
    const peta = new Map();
    rows.forEach((r) => {
      const tahun = String(r.tanggal_mulai || "").slice(0, 4) || "—";
      peta.set(tahun, (peta.get(tahun) || 0) + (Number(r.jumlah_jam) || 0));
    });
    return [...peta.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [rows]);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function kirim() {
    if (!form.judul.trim()) {
      toast.error("Judul kegiatan wajib diisi");
      return;
    }
    setSaving(true);
    try {
      const jam = String(form.jumlah_jam ?? "").trim();
      await simpan({
        data: {
          id: edit?.id,
          staff_id: staff.id,
          jenis: form.jenis,
          judul: form.judul,
          penyelenggara: form.penyelenggara,
          tanggal_mulai: form.tanggal_mulai,
          tanggal_selesai: form.tanggal_selesai || null,
          jumlah_jam: jam === "" ? null : Number(jam),
          sertifikat: form.sertifikat,
          sertifikat_nama: form.sertifikat_nama,
          catatan: form.catatan,
        },
      });
      toast.success(edit ? "Pelatihan diperbarui" : "Pelatihan ditambahkan");
      setOpen(false);
      muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan pelatihan");
    } finally {
      setSaving(false);
    }
  }

  async function hapus(r) {
    try {
      await simpanUmum({ data: { tabel: "Training", aksi: "delete", id: r.id } });
      toast.success("Pelatihan ditandai terhapus");
      muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menghapus pelatihan");
    }
  }

  return (
    <Panel
      title="Orientasi & pelatihan"
      description="KKS 3.1 — riwayat pengembangan kompetensi berkelanjutan"
      actions={
        boleh ? (
          <Button
            size="sm"
            className="h-7 gap-1 text-[11px]"
            onClick={() => {
              setEdit(null);
              setOpen(true);
            }}
          >
            <Plus className="h-3 w-3" />
            Tambah
          </Button>
        ) : null
      }
    >
      <div className="mb-2 flex flex-wrap gap-1.5">
        {perTahun.length === 0 ? (
          <span className="text-[11px] text-muted-foreground">Total jam belum ada</span>
        ) : (
          perTahun.map(([tahun, jam]) => (
            <span
              key={tahun}
              className="rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[11px] font-semibold"
            >
              {tahun}: {jam} jam
            </span>
          ))
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-[12px]">
          <thead>
            <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-2 py-1 font-semibold">Tanggal</th>
              <th className="px-2 py-1 font-semibold">Kegiatan</th>
              <th className="px-2 py-1 font-semibold">Jenis</th>
              <th className="px-2 py-1 font-semibold">Jam</th>
              <th className="px-2 py-1 font-semibold">Sertifikat</th>
              {boleh ? <th className="w-24 px-2 py-1" /> : null}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-2 py-3 text-center text-muted-foreground">
                  Memuat…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-2 py-3 text-center text-muted-foreground">
                  Belum ada riwayat pelatihan
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="border-b border-border align-top last:border-0">
                  <td className="px-2 py-1.5 tnum">{formatTanggal(r.tanggal_mulai)}</td>
                  <td className="px-2 py-1.5">
                    <p className="font-semibold text-foreground">{r.judul}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {r.penyelenggara || "—"}
                    </p>
                  </td>
                  <td className="px-2 py-1.5">{labelJenis(r.jenis)}</td>
                  <td className="px-2 py-1.5 tnum">{r.jumlah_jam ?? "—"}</td>
                  <td className="px-2 py-1.5">
                    {bolehBerkas ? (
                      <BukaBerkas value={r.sertifikat} nama={r.sertifikat_nama} />
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        {r.sertifikat ? "Privat" : "—"}
                      </span>
                    )}
                  </td>
                  {boleh ? (
                    <td className="px-2 py-1.5">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEdit(r);
                            setOpen(true);
                          }}
                          className="rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold hover:bg-muted"
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => hapus(r)}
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
              {edit ? "Ubah pelatihan" : "Tambah pelatihan"}
            </SheetTitle>
          </SheetHeader>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            <Field label="Jenis" required>
              <Select value={form.jenis} onChange={(e) => set("jenis", e.target.value)}>
                {JENIS_TRAINING.map((j) => (
                  <option key={j.value} value={j.value}>
                    {j.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Judul kegiatan" required>
              <Input value={form.judul} onChange={(e) => set("judul", e.target.value)} />
            </Field>
            <Field label="Penyelenggara">
              <Input
                value={form.penyelenggara}
                onChange={(e) => set("penyelenggara", e.target.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mulai" required>
                <Input
                  type="date"
                  value={form.tanggal_mulai}
                  onChange={(e) => set("tanggal_mulai", e.target.value)}
                />
              </Field>
              <Field label="Selesai">
                <Input
                  type="date"
                  value={form.tanggal_selesai}
                  onChange={(e) => set("tanggal_selesai", e.target.value)}
                />
              </Field>
            </div>
            <Field label="Jumlah jam pelajaran">
              <Input
                type="number"
                step="any"
                value={form.jumlah_jam}
                onChange={(e) => set("jumlah_jam", e.target.value)}
              />
            </Field>
            <BerkasField
              label="Sertifikat"
              value={form.sertifikat}
              nama={form.sertifikat_nama}
              hint="Disimpan privat di dalam aplikasi."
              onChange={({ berkas, nama }) =>
                setForm((f) => ({ ...f, sertifikat: berkas, sertifikat_nama: nama }))
              }
            />
            <Field label="Catatan">
              <Textarea
                rows={2}
                value={form.catatan}
                onChange={(e) => set("catatan", e.target.value)}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 border-t border-border p-3">
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button size="sm" onClick={kirim} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Simpan
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </Panel>
  );
}