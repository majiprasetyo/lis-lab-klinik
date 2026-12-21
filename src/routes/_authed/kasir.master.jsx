import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Plus, Save } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { PilihTesDicover } from "@/components/kasir/PilihTesDicover";
import { LABEL_JENIS_INSTANSI } from "@/lib/fktp-mitra";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/lib/AuthContext";
import { isAdmin } from "@/lib/roles";
import { simpanAlasanPembebasanFn, simpanInstansiFn } from "@/lib/server-fns";
import { daftarAktif } from "@/lib/lab-api";

export const Route = createFileRoute("/_authed/kasir/master")({
  component: MasterKasirPage,
  head: () => ({ meta: [{ title: "Pengaturan Kasir · LIS Labkes Purwakarta" }] }),
});

const ALASAN_KOSONG = { id: "", nama: "", keterangan: "", urutan: "", aktif: true };
const INSTANSI_KOSONG = {
  id: "",
  nama: "",
  alamat: "",
  kontak: "",
  no_pks: "",
  jenis: "umum",
  kode_faskes: "",
  tes_dicover: [],
  aktif: true,
};

function MasterKasirPage() {
  const { user } = useAuth();
  const boleh = isAdmin(user);

  const simpanAlasan = useServerFn(simpanAlasanPembebasanFn);
  const simpanInstansi = useServerFn(simpanInstansiFn);

  const [alasan, setAlasan] = useState([]);
  const [instansi, setInstansi] = useState([]);
  const [tests, setTests] = useState([]);
  const [paket, setPaket] = useState([]);
  const [formAlasan, setFormAlasan] = useState(ALASAN_KOSONG);
  const [formInstansi, setFormInstansi] = useState(INSTANSI_KOSONG);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const muat = useCallback(async () => {
    const [a, i, t, pk] = await Promise.all([
      daftarAktif("AlasanPembebasan", {}, { sort: "urutan", limit: 200 }),
      daftarAktif("Instansi", {}, { sort: "nama", limit: 200 }),
      daftarAktif("Test", {}, { sort: "urutan", limit: 500 }),
      daftarAktif("Paket", {}, { sort: "nama", limit: 300 }),
    ]);
    setAlasan(a);
    setInstansi(i);
    setTests(t);
    setPaket(pk);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (boleh) muat();
  }, [boleh, muat]);

  async function simpanA() {
    setBusy(true);
    try {
      await simpanAlasan({
        data: {
          id: formAlasan.id || undefined,
          nama: formAlasan.nama,
          keterangan: formAlasan.keterangan,
          urutan: formAlasan.urutan ? Number(formAlasan.urutan) : null,
          aktif: formAlasan.aktif,
        },
      });
      toast.success("Alasan pembebasan tersimpan.");
      setFormAlasan(ALASAN_KOSONG);
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan alasan.");
    } finally {
      setBusy(false);
    }
  }

  async function simpanI() {
    setBusy(true);
    try {
      await simpanInstansi({
        data: {
          id: formInstansi.id || undefined,
          nama: formInstansi.nama,
          alamat: formInstansi.alamat,
          kontak: formInstansi.kontak,
          no_pks: formInstansi.no_pks,
          jenis: formInstansi.jenis,
          kode_faskes: formInstansi.kode_faskes,
          tes_dicover: formInstansi.tes_dicover,
          aktif: formInstansi.aktif,
        },
      });
      toast.success("Instansi tersimpan.");
      setFormInstansi(INSTANSI_KOSONG);
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan instansi.");
    } finally {
      setBusy(false);
    }
  }

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">Master kasir hanya dapat dikelola admin.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pengaturan Kasir"
        description="Alasan pembebasan biaya dan instansi penjamin tagihan."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
            Alasan pembebasan
          </p>
          <div className="space-y-2">
            <Field label="Nama alasan" required>
              <Input
                value={formAlasan.nama}
                onChange={(e) => setFormAlasan({ ...formAlasan, nama: e.target.value })}
                placeholder="Program pemerintah, pegawai/dinas, lainnya"
              />
            </Field>
            <Field label="Keterangan">
              <Textarea
                rows={2}
                value={formAlasan.keterangan}
                onChange={(e) => setFormAlasan({ ...formAlasan, keterangan: e.target.value })}
              />
            </Field>
            <div className="flex items-center gap-4">
              <Field label="Urutan" className="w-24">
                <Input
                  type="number"
                  value={formAlasan.urutan}
                  onChange={(e) => setFormAlasan({ ...formAlasan, urutan: e.target.value })}
                />
              </Field>
              <label className="flex items-center gap-2 pt-4 text-[12px] font-semibold">
                <Switch
                  checked={formAlasan.aktif}
                  onCheckedChange={(v) => setFormAlasan({ ...formAlasan, aktif: v })}
                />
                Aktif
              </label>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={simpanA} disabled={busy || !formAlasan.nama.trim()}>
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Simpan
              </Button>
              {formAlasan.id ? (
                <Button size="sm" variant="outline" onClick={() => setFormAlasan(ALASAN_KOSONG)}>
                  Batal ubah
                </Button>
              ) : null}
            </div>
          </div>

          <div className="mt-3 divide-y divide-border rounded border border-border">
            {loading ? (
              <p className="px-3 py-3 text-[12px] text-muted-foreground">Memuat…</p>
            ) : alasan.length === 0 ? (
              <p className="px-3 py-3 text-[12px] text-muted-foreground">Belum ada alasan.</p>
            ) : (
              alasan.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() =>
                    setFormAlasan({
                      id: a.id,
                      nama: a.nama || "",
                      keterangan: a.keterangan || "",
                      urutan: a.urutan ?? "",
                      aktif: a.aktif !== false,
                    })
                  }
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12px] hover:bg-muted/50"
                >
                  <span>{a.nama}</span>
                  <StatusBadge tone={a.aktif === false ? "gray" : "green"}>
                    {a.aktif === false ? "Nonaktif" : "Aktif"}
                  </StatusBadge>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
            Instansi penjamin
          </p>
          <div className="space-y-2">
            <Field label="Nama instansi" required>
              <Input
                value={formInstansi.nama}
                onChange={(e) => setFormInstansi({ ...formInstansi, nama: e.target.value })}
              />
            </Field>
            <Field label="Alamat">
              <Textarea
                rows={2}
                value={formInstansi.alamat}
                onChange={(e) => setFormInstansi({ ...formInstansi, alamat: e.target.value })}
              />
            </Field>
            <Field label="Kontak">
              <Input
                value={formInstansi.kontak}
                onChange={(e) => setFormInstansi({ ...formInstansi, kontak: e.target.value })}
              />
            </Field>
            <Field label="No. PKS / perjanjian kerja sama" hint="Tampil di kasir & dokumen tagihan">
              <Input
                value={formInstansi.no_pks}
                onChange={(e) => setFormInstansi({ ...formInstansi, no_pks: e.target.value })}
                placeholder="Contoh: 445/012/PKS/2026"
              />
            </Field>
            <Field label="Jenis">
              <Select
                value={formInstansi.jenis}
                onChange={(e) => setFormInstansi({ ...formInstansi, jenis: e.target.value })}
              >
                {Object.entries(LABEL_JENIS_INSTANSI).map(([nilai, label]) => (
                  <option key={nilai} value={nilai}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            {formInstansi.jenis === "fktp_mitra" ? (
              <>
                <Field
                  label="Kode faskes BPJS"
                  hint="Kode provider PCare — untuk mengenali pasien FKTP ini saat cek peserta"
                >
                  <Input
                    value={formInstansi.kode_faskes}
                    onChange={(e) =>
                      setFormInstansi({ ...formInstansi, kode_faskes: e.target.value })
                    }
                    placeholder="Contoh: 0123B456"
                  />
                </Field>
                <Field
                  label="Tes yang ditanggung FKTP"
                  hint="Ditagihkan ke FKTP per bulan dengan tarif umum; tes lain dibayar pasien"
                >
                  <PilihTesDicover
                    nilai={formInstansi.tes_dicover}
                    onChange={(v) => setFormInstansi({ ...formInstansi, tes_dicover: v })}
                    tests={tests}
                    paket={paket}
                  />
                </Field>
              </>
            ) : null}
            <label className="flex items-center gap-2 text-[12px] font-semibold">
              <Switch
                checked={formInstansi.aktif}
                onCheckedChange={(v) => setFormInstansi({ ...formInstansi, aktif: v })}
              />
              Aktif
            </label>
            <div className="flex gap-2">
              <Button size="sm" onClick={simpanI} disabled={busy || !formInstansi.nama.trim()}>
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Simpan
              </Button>
              {formInstansi.id ? (
                <Button size="sm" variant="outline" onClick={() => setFormInstansi(INSTANSI_KOSONG)}>
                  Batal ubah
                </Button>
              ) : null}
            </div>
          </div>

          <div className="mt-3 divide-y divide-border rounded border border-border">
            {loading ? (
              <p className="px-3 py-3 text-[12px] text-muted-foreground">Memuat…</p>
            ) : instansi.length === 0 ? (
              <p className="px-3 py-3 text-[12px] text-muted-foreground">Belum ada instansi.</p>
            ) : (
              instansi.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  onClick={() =>
                    setFormInstansi({
                      id: i.id,
                      nama: i.nama || "",
                      alamat: i.alamat || "",
                      kontak: i.kontak || "",
                      no_pks: i.no_pks || "",
                      jenis: i.jenis === "fktp_mitra" ? "fktp_mitra" : "umum",
                      kode_faskes: i.kode_faskes || "",
                      tes_dicover: Array.isArray(i.tes_dicover) ? i.tes_dicover : [],
                      aktif: i.aktif !== false,
                    })
                  }
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12px] hover:bg-muted/50"
                >
                  <span>
                    <span className="font-semibold">{i.nama}</span>
                    {i.jenis === "fktp_mitra" ? (
                      <span className="ml-1 text-muted-foreground">
                        · FKTP mitra ({(i.tes_dicover || []).length} tes)
                      </span>
                    ) : null}
                    {i.kontak ? <span className="ml-1 text-muted-foreground">· {i.kontak}</span> : null}
                  </span>
                  <StatusBadge tone={i.aktif === false ? "gray" : "green"}>
                    {i.aktif === false ? "Nonaktif" : "Aktif"}
                  </StatusBadge>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}