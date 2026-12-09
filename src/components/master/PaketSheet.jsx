import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, num } from "@/components/common/Field";
import { KonfirmasiHapus } from "@/components/common/KonfirmasiHapus";
import { simpanData } from "@/lib/server-fns";
import { GRUP_PAKET } from "@/lib/paket-grup";
import { rupiah } from "@/lib/format";

const KOSONG = {
  kode: "",
  nama: "",
  bagian: "",
  grup_paket: "",
  nama_dasar_paket: "",
  tarif: "",
  kode_elabkesda: "",
  aktif: true,
  jasa_sarana: "",
  jasa_pelayanan: "",
  jasa_dokter: "",
  jasa_bidan: "",
  jasa_perawat: "",
  test_kode: [],
};

const BAGIAN = [
  "Hematologi",
  "Kimia Klinik",
  "Urinalisis",
  "Feses",
  "Imunoserologi",
  "Molekuler",
  "Mikrobiologi",
  "Toksikologi",
  "Pemeriksaan Umum",
];

/** Formulir paket pemeriksaan (master). */
export function PaketSheet({ open, onOpenChange, paket, tests = [], onSaved }) {
  const simpan = useServerFn(simpanData);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!open) return;
    setQ("");
    if (!paket) {
      setForm(KOSONG);
      return;
    }
    const k = paket.komponen_tarif || {};
    setForm({
      ...KOSONG,
      ...paket,
      tarif: paket.tarif ?? "",
      jasa_sarana: k.jasa_sarana ?? "",
      jasa_pelayanan: k.jasa_pelayanan ?? "",
      jasa_dokter: k.jasa_dokter ?? "",
      jasa_bidan: k.jasa_bidan ?? "",
      jasa_perawat: k.jasa_perawat ?? "",
      test_kode: Array.isArray(paket.test_kode) ? paket.test_kode : [],
    });
  }, [open, paket]);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function toggleTes(kode) {
    setForm((f) => {
      const ada = f.test_kode.includes(kode);
      return {
        ...f,
        test_kode: ada ? f.test_kode.filter((k) => k !== kode) : [...f.test_kode, kode],
      };
    });
  }

  const daftarTes = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return tests.filter(
      (t) =>
        !kata ||
        [t.kode, t.nama].some((v) => String(v || "").toLowerCase().includes(kata))
    );
  }, [tests, q]);

  const jumlahKomponen = useMemo(
    () =>
      ["jasa_sarana", "jasa_pelayanan", "jasa_dokter", "jasa_bidan", "jasa_perawat"].reduce(
        (n, k) => n + (num(form[k]) || 0),
        0
      ),
    [form]
  );

  async function simpanForm() {
    if (!form.kode.trim() || !form.nama.trim()) {
      toast.error("Kode dan nama paket wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          tabel: "Paket",
          aksi: paket ? "update" : "create",
          id: paket?.id,
          data: {
            kode: form.kode.trim(),
            nama: form.nama.trim(),
            bagian: form.bagian || "",
            grup_paket: form.grup_paket || "",
            nama_dasar_paket: (form.nama_dasar_paket || "").trim(),
            tarif: num(form.tarif),
            kode_elabkesda: (form.kode_elabkesda || "").trim(),
            aktif: !!form.aktif,
            komponen_tarif: {
              jasa_sarana: num(form.jasa_sarana),
              jasa_pelayanan: num(form.jasa_pelayanan),
              jasa_dokter: num(form.jasa_dokter),
              jasa_bidan: num(form.jasa_bidan),
              jasa_perawat: num(form.jasa_perawat),
            },
            test_kode: form.test_kode,
          },
        },
      });
      toast.success(paket ? "Paket diperbarui" : "Paket ditambahkan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan paket");
    } finally {
      setSaving(false);
    }
  }

  async function hapus() {
    try {
      await simpan({ data: { tabel: "Paket", aksi: "delete", id: paket.id } });
      toast.success("Paket ditandai terhapus");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menghapus paket");
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[460px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {paket ? "Ubah paket pemeriksaan" : "Tambah paket pemeriksaan"}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kode paket" required>
              <Input value={form.kode} onChange={(e) => set("kode", e.target.value)} />
            </Field>
            <Field label="Bagian">
              <Select value={form.bagian} onChange={(e) => set("bagian", e.target.value)}>
                <option value="">— Pilih —</option>
                {BAGIAN.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Nama paket" required>
            <Input value={form.nama} onChange={(e) => set("nama", e.target.value)} />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Grup chip" hint="Kosongkan = otomatis dari kategori isi paket">
              <Select
                value={form.grup_paket || ""}
                onChange={(e) => set("grup_paket", e.target.value)}
              >
                <option value="">— Otomatis —</option>
                {GRUP_PAKET.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Nama dasar (varian)"
              hint="Kosongkan = otomatis dari teks sebelum tanda kurung"
            >
              <Input
                value={form.nama_dasar_paket || ""}
                maxLength={120}
                onChange={(e) => set("nama_dasar_paket", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Tarif paket (Rp)">
              <Input
                type="number"
                min="0"
                value={form.tarif}
                onChange={(e) => set("tarif", e.target.value)}
              />
            </Field>
            <Field label="Kode e-Labkesda">
              <Input
                value={form.kode_elabkesda}
                maxLength={40}
                onChange={(e) => set("kode_elabkesda", e.target.value)}
              />
            </Field>
          </div>

          <div className="rounded border border-border bg-muted/40 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Komponen tarif
              </span>
              <span className="tnum text-[11px] font-semibold text-foreground">
                Rp {rupiah(jumlahKomponen)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Jasa sarana">
                <Input
                  type="number"
                  min="0"
                  value={form.jasa_sarana}
                  onChange={(e) => set("jasa_sarana", e.target.value)}
                />
              </Field>
              <Field label="Jasa pelayanan">
                <Input
                  type="number"
                  min="0"
                  value={form.jasa_pelayanan}
                  onChange={(e) => set("jasa_pelayanan", e.target.value)}
                />
              </Field>
              <Field label="Jasa dokter">
                <Input
                  type="number"
                  min="0"
                  value={form.jasa_dokter}
                  onChange={(e) => set("jasa_dokter", e.target.value)}
                />
              </Field>
              <Field label="Jasa bidan">
                <Input
                  type="number"
                  min="0"
                  value={form.jasa_bidan}
                  onChange={(e) => set("jasa_bidan", e.target.value)}
                />
              </Field>
              <Field label="Jasa perawat">
                <Input
                  type="number"
                  min="0"
                  value={form.jasa_perawat}
                  onChange={(e) => set("jasa_perawat", e.target.value)}
                />
              </Field>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-foreground">
                Pemeriksaan dalam paket
              </span>
              <span className="text-[11px] text-muted-foreground">
                {form.test_kode.length} dipilih
              </span>
            </div>
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari kode atau nama pemeriksaan…"
            />
            <div className="mt-1 max-h-52 overflow-y-auto rounded border border-border bg-card p-1">
              {daftarTes.map((t) => {
                const dipilih = form.test_kode.includes(t.kode);
                return (
                  <label
                    key={t.kode}
                    className={`flex cursor-pointer items-start gap-2 rounded px-2 py-1 ${
                      dipilih ? "bg-accent" : "hover:bg-muted/70"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={dipilih}
                      onChange={() => toggleTes(t.kode)}
                      className="mt-0.5 h-3.5 w-3.5 accent-teal-600"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-medium text-foreground">
                        {t.nama}
                      </span>
                      <span className="tnum block text-[11px] text-muted-foreground">
                        {t.kode}
                        {dipilih ? ` · urutan ${form.test_kode.indexOf(t.kode) + 1}` : ""}
                      </span>
                    </span>
                  </label>
                );
              })}
              {daftarTes.length === 0 ? (
                <p className="px-2 py-2 text-[12px] text-muted-foreground">
                  Tidak ada pemeriksaan yang cocok.
                </p>
              ) : null}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Urutan tes mengikuti urutan pemeriksaan yang dipilih.
            </p>
          </div>

          <label className="flex items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              className="h-4 w-4 accent-teal-600"
              checked={!!form.aktif}
              onChange={(e) => set("aktif", e.target.checked)}
            />
            Aktif (dapat dipilih saat pendaftaran)
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border p-3">
          {paket ? (
            <KonfirmasiHapus onConfirm={hapus} judul="Tandai paket terhapus?" />
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button size="sm" onClick={simpanForm} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Simpan
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}