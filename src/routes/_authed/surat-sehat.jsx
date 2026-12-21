import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Stethoscope } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { useAuth } from "@/lib/AuthContext";
import { canKonsul, canManageMaster } from "@/lib/roles";
import { rupiah } from "@/lib/format";
import { PAKET_SKS } from "@/lib/katalog-sks";
import { muatPengaturanSksFn, pasangKatalogSksFn, simpanItemSksFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/surat-sehat")({
  component: SuratSehatPage,
  head: () => ({ meta: [{ title: "Pengaturan Surat Sehat · LIS Labkes Purwakarta" }] }),
});

const KOSONG = {
  nama: "",
  tipe_hasil: "kualitatif",
  satuan: "",
  metode: "",
  opsi_hasil: "Normal\nTidak normal",
  nilai_bawaan: "Normal",
  nilai_normal_teks: "Normal",
  urutan: "",
  dapat_dipesan: true,
  di_paket: false,
};

function SuratSehatPage() {
  const { user } = useAuth();
  const boleh = canKonsul(user) || canManageMaster(user);
  const muat = useServerFn(muatPengaturanSksFn);
  const simpan = useServerFn(simpanItemSksFn);
  const pasang = useServerFn(pasangKatalogSksFn);

  const [data, setData] = useState({ items: [], paket: null, bolehTarif: false });
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  const [memasang, setMemasang] = useState(false);

  const isi = useCallback(async () => {
    setLoading(true);
    try {
      setData(await muat());
    } catch (err) {
      toast.error(err?.message || "Gagal memuat pengaturan");
    } finally {
      setLoading(false);
    }
  }, [muat]);

  useEffect(() => {
    if (boleh) isi();
  }, [boleh, isi]);

  function buka(it) {
    setEdit(
      it
        ? {
            ...it,
            opsi_hasil: it.opsi_hasil.join("\n"),
            urutan: it.urutan ?? "",
          }
        : { ...KOSONG }
    );
  }

  const set = (k, v) => setEdit((e) => ({ ...e, [k]: v }));

  async function kirim(e) {
    e.preventDefault();
    if (!String(edit.nama || "").trim()) {
      toast.error("Nama pemeriksaan wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          id: edit.id || undefined,
          nama: edit.nama.trim(),
          tipe_hasil: edit.tipe_hasil,
          satuan: edit.satuan || "",
          metode: edit.metode || "",
          opsi_hasil: String(edit.opsi_hasil || "")
            .split(/[\n,]/)
            .map((o) => o.trim())
            .filter(Boolean),
          nilai_bawaan: edit.nilai_bawaan || "",
          nilai_normal_teks: edit.nilai_normal_teks || "",
          urutan: edit.urutan === "" ? null : Math.round(Number(edit.urutan)) || 0,
          dapat_dipesan: !!edit.dapat_dipesan,
          di_paket: data.paket ? !!edit.di_paket : undefined,
        },
      });
      toast.success(edit.id ? "Pemeriksaan diperbarui" : "Pemeriksaan ditambahkan");
      setEdit(null);
      isi();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  }

  async function pasangKatalog() {
    setMemasang(true);
    try {
      const r = await pasang();
      toast.success(
        `Katalog: ${r.dibuat.length} dibuat, ${r.ditandai.length} dilengkapi, ${r.sudahAda.length} sudah ada. ${r.paket}`,
        { duration: 8000 }
      );
      if (r.bertarif.length) {
        toast.warning(
          `Masih bertarif (minta admin ubah ke Rp 0 agar harga SKS tetap): ${r.bertarif.join(", ")}`,
          { duration: 12000 }
        );
      }
      isi();
    } catch (err) {
      toast.error(err?.message || "Gagal memasang katalog");
    } finally {
      setMemasang(false);
    }
  }

  if (!boleh) {
    return (
      <div>
        <PageHeader title="Pengaturan Surat Sehat" />
        <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Halaman ini untuk dokter, admin, dan mutu.
        </p>
      </div>
    );
  }

  const isiPaket = data.items.filter((i) => i.di_paket);
  const tambahan = data.items.filter((i) => !i.di_paket);

  return (
    <div>
      <PageHeader
        title="Pengaturan Surat Sehat"
        description="Pemeriksaan fisik yang tercetak di Surat Keterangan Sehat — diatur oleh dokter"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              disabled={memasang}
              onClick={pasangKatalog}
            >
              <Stethoscope className="h-3.5 w-3.5" />
              {data.items.length ? "Lengkapi katalog bawaan" : "Pasang katalog bawaan"}
            </Button>
            <Button size="sm" className="h-8 gap-1.5 text-[12px]" onClick={() => buka(null)}>
              <Plus className="h-3.5 w-3.5" />
              Tambah pemeriksaan
            </Button>
          </div>
        }
      />

      <div className="mb-3 rounded-xl border border-border bg-card px-3 py-2.5 text-[12px] shadow-sm">
        {data.paket ? (
          <p>
            <b>Paket {data.paket.nama}</b> · Rp {rupiah(data.paket.tarif)} — berisi{" "}
            {isiPaket.length} pemeriksaan. Item tambahan bertarif Rp 0, jadi harga surat tetap
            walaupun pasien minta pemeriksaan lain.{" "}
            <span className="text-muted-foreground">
              {data.bolehTarif ? "Tarif diubah di menu Paket Pemeriksaan." : "Tarif diatur admin."}
            </span>
          </p>
        ) : (
          <p className="text-amber-800">
            Paket {PAKET_SKS.nama} belum ada — klik <b>Pasang katalog bawaan</b> untuk membuat paket
            (Rp {rupiah(PAKET_SKS.tarif)}) dan daftar pemeriksaan fisik.
          </p>
        )}
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Memuat…
        </p>
      ) : (
        <div className="space-y-3">
          <TabelItem
            judul={`Isi paket ${data.paket?.nama || "SKS"}`}
            ket="Selalu diperiksa untuk setiap surat sehat"
            items={isiPaket}
            onEdit={buka}
          />
          <TabelItem
            judul="Pemeriksaan tambahan"
            ket="Dicentang di pendaftaran / konsultasi bila pasien atau instansi memintanya"
            items={tambahan}
            onEdit={buka}
          />
        </div>
      )}

      <Sheet open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{edit?.id ? "Ubah pemeriksaan" : "Tambah pemeriksaan fisik"}</SheetTitle>
          </SheetHeader>
          {edit ? (
            <form onSubmit={kirim} className="mt-3 space-y-3 px-1">
              <Field label="Nama pemeriksaan" required>
                <Input
                  value={edit.nama}
                  maxLength={120}
                  onChange={(e) => set("nama", e.target.value)}
                  placeholder="Contoh: Tes keseimbangan (Romberg)"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tipe hasil">
                  <Select
                    value={edit.tipe_hasil}
                    onChange={(e) => set("tipe_hasil", e.target.value)}
                  >
                    <option value="kualitatif">Pilihan / teks</option>
                    <option value="numerik">Angka</option>
                  </Select>
                </Field>
                <Field label="Satuan">
                  <Input
                    value={edit.satuan}
                    maxLength={30}
                    onChange={(e) => set("satuan", e.target.value)}
                    placeholder="Contoh: cm, mmHg"
                  />
                </Field>
              </div>
              <Field label="Metode / alat">
                <Input
                  value={edit.metode}
                  maxLength={80}
                  onChange={(e) => set("metode", e.target.value)}
                  placeholder="Contoh: Snellen, garpu tala"
                />
              </Field>
              {edit.tipe_hasil === "kualitatif" ? (
                <>
                  <Field label="Pilihan hasil" hint="Satu pilihan per baris.">
                    <Textarea
                      rows={4}
                      value={edit.opsi_hasil}
                      onChange={(e) => set("opsi_hasil", e.target.value)}
                    />
                  </Field>
                  <Field
                    label="Nilai bawaan"
                    hint="Langsung terisi saat input hasil; petugas cukup mengubah yang tidak normal. Kosongkan bila harus diisi manual."
                  >
                    <Input
                      value={edit.nilai_bawaan}
                      maxLength={120}
                      onChange={(e) => set("nilai_bawaan", e.target.value)}
                    />
                  </Field>
                </>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Nilai normal">
                  <Input
                    value={edit.nilai_normal_teks}
                    maxLength={120}
                    onChange={(e) => set("nilai_normal_teks", e.target.value)}
                  />
                </Field>
                <Field label="Urutan tampil" hint="Kecil = di atas">
                  <Input
                    type="number"
                    value={edit.urutan}
                    onChange={(e) => set("urutan", e.target.value)}
                  />
                </Field>
              </div>
              {data.paket ? (
                <label className="flex items-start gap-2 text-[12px]">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={!!edit.di_paket}
                    onChange={(e) => set("di_paket", e.target.checked)}
                  />
                  <span>
                    <b>Masuk paket {data.paket.nama}</b> — selalu diperiksa untuk setiap surat sehat
                  </span>
                </label>
              ) : null}
              <label className="flex items-start gap-2 text-[12px]">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={!!edit.dapat_dipesan}
                  onChange={(e) => set("dapat_dipesan", e.target.checked)}
                />
                <span>
                  <b>Tampil di pendaftaran</b> — bisa dicentang sebagai pemeriksaan tambahan
                </span>
              </label>
              {edit.id && edit.tarif > 0 ? (
                <p className="rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900">
                  Pemeriksaan ini bertarif Rp {rupiah(edit.tarif)} — menambah harga di luar paket.
                  Minta admin mengubah tarif bila harga surat ingin tetap.
                </p>
              ) : null}
              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" size="sm" onClick={() => setEdit(null)}>
                  Batal
                </Button>
                <Button type="submit" size="sm" disabled={saving}>
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Simpan
                </Button>
              </div>
            </form>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function TabelItem({ judul, ket, items, onEdit }) {
  return (
    <section className="rounded-xl border border-border bg-card shadow-sm">
      <header className="border-b border-border px-3 py-2">
        <p className="text-[13px] font-bold text-foreground">
          {judul} <span className="font-normal text-muted-foreground">· {items.length}</span>
        </p>
        <p className="text-[11px] text-muted-foreground">{ket}</p>
      </header>
      {items.length ? (
        <table className="w-full text-[12px]">
          <thead className="bg-muted/50 text-left text-[11px] uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-1.5">Pemeriksaan</th>
              <th className="px-3 py-1.5">Pilihan hasil</th>
              <th className="px-3 py-1.5">Nilai bawaan</th>
              <th className="px-3 py-1.5">Nilai normal</th>
              <th className="px-3 py-1.5 text-right">Tarif</th>
              <th className="w-16" />
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id} className="border-t border-border">
                <td className="px-3 py-1.5">
                  <p className="font-semibold text-foreground">{it.nama}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {[it.kode, it.satuan, it.metode].filter(Boolean).join(" · ")}
                    {it.dapat_dipesan ? "" : " · tidak tampil di pendaftaran"}
                  </p>
                </td>
                <td className="px-3 py-1.5 text-muted-foreground">
                  {it.tipe_hasil === "numerik"
                    ? "Angka"
                    : it.opsi_hasil.join(" / ") || "Teks bebas"}
                </td>
                <td className="px-3 py-1.5">{it.nilai_bawaan || "—"}</td>
                <td className="px-3 py-1.5">{it.nilai_normal_teks || "—"}</td>
                <td
                  className={`px-3 py-1.5 text-right ${it.tarif > 0 ? "font-semibold text-amber-700" : "text-muted-foreground"}`}
                >
                  Rp {rupiah(it.tarif)}
                </td>
                <td className="px-2 py-1.5 text-right">
                  <button
                    type="button"
                    onClick={() => onEdit(it)}
                    className="inline-flex items-center gap-1 rounded border border-border bg-white px-2 py-0.5 text-[11px] font-semibold hover:border-primary/50"
                  >
                    <Pencil className="h-3 w-3" />
                    Ubah
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="px-3 py-4 text-center text-[12px] text-muted-foreground">Belum ada.</p>
      )}
    </section>
  );
}
