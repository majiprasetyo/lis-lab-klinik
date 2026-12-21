import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Plus, Users } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { PilihPemeriksaan } from "@/components/pendaftaran/PilihPemeriksaan";
import { useAuth } from "@/lib/AuthContext";
import { canRegister, canKasir, canLihatKasir } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal, rupiah } from "@/lib/format";
import { tanggalJakarta } from "@/lib/waktu";
import { LOKASI_DEFAULT } from "@/lib/quicktext";
import { KEPERLUAN_UMUM } from "@/lib/surat";
import { buatKolektifFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/kolektif/")({
  component: KolektifPage,
  head: () => ({
    meta: [{ title: "MCU & Kolektif Instansi · LIS Labkes Purwakarta" }],
  }),
});

const PERAN_LIHAT = ["analis", "validator", "mutu", "pimpinan", "dokter"];

const FORM_KOSONG = {
  nama_kegiatan: "",
  instansi_id: "",
  tanggal: "",
  keperluan: "",
  dokter_pengirim: "",
  pengirim_telp: "",
  nomor_surat: "",
  lokasi_pengambilan: LOKASI_DEFAULT,
  catatan: "",
};

function KolektifPage() {
  const { user } = useAuth();
  const bolehBuat = canRegister(user);
  const boleh =
    bolehBuat || canLihatKasir(user) || canKasir(user) || PERAN_LIHAT.includes(user?.lab_role);
  const navigate = useNavigate();
  const buat = useServerFn(buatKolektifFn);

  const [rows, setRows] = useState([]);
  const [instansi, setInstansi] = useState([]);
  const [tests, setTests] = useState([]);
  const [paket, setPaket] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formBuka, setFormBuka] = useState(false);
  const [form, setForm] = useState(() => ({
    ...FORM_KOSONG,
    tanggal: tanggalJakarta(),
  }));
  const [selected, setSelected] = useState({});
  const [paketDipilih, setPaketDipilih] = useState({});
  const [saving, setSaving] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [k, i, t, p] = await Promise.all([
        daftarAktif("Kolektif", {}, { sort: "-tanggal", limit: 300 }),
        bolehBuat
          ? daftarAktif("Instansi", { aktif: { $ne: false } }, { sort: "nama", limit: 300 })
          : [],
        bolehBuat ? daftarAktif("Test", {}, { sort: "urutan", limit: 500 }) : [],
        bolehBuat
          ? daftarAktif("Paket", { aktif: { $ne: false } }, { sort: "nama", limit: 300 })
          : [],
      ]);
      setRows(k);
      setInstansi(i);
      setTests(t);
      setPaket(p);
    } catch (err) {
      toast.error(err?.message || "Gagal memuat data");
    } finally {
      setLoading(false);
    }
  }, [bolehBuat]);

  useEffect(() => {
    if (boleh) muat();
  }, [boleh, muat]);

  const petaTest = useMemo(() => new Map(tests.map((t) => [t.kode, t])), [tests]);

  const dariPaket = useMemo(() => {
    const map = new Map();
    Object.values(paketDipilih).forEach((p) =>
      (Array.isArray(p.test_kode) ? p.test_kode : []).forEach((kode) => {
        if (!petaTest.has(kode)) return;
        if (!map.has(kode)) map.set(kode, []);
        map.get(kode).push(p.nama);
      })
    );
    return map;
  }, [paketDipilih, petaTest]);

  /** Seluruh item per peserta: tes dari paket (dengan paket asalnya) lalu tes satuan. */
  const items = useMemo(() => {
    const map = new Map();
    Object.values(paketDipilih).forEach((p) =>
      (Array.isArray(p.test_kode) ? p.test_kode : []).forEach((kode) => {
        const t = petaTest.get(kode);
        if (t && !map.has(kode)) map.set(kode, { t, p });
      })
    );
    Object.values(selected).forEach((t) => {
      if (!map.has(t.kode)) map.set(t.kode, { t, p: null });
    });
    return [...map.values()].map(({ t, p }) => ({
      test_kode: t.kode,
      test_nama: t.nama,
      paket_kode: p?.kode || "",
      paket_id: p?.id || "",
      paket_nama: p?.nama || "",
      bagian: t.bagian || "",
      jenis_spesimen: t.jenis_spesimen || "",
    }));
  }, [paketDipilih, selected, petaTest]);

  const tarifPeserta = useMemo(() => {
    const paketTotal = Object.values(paketDipilih).reduce((n, p) => n + (Number(p.tarif) || 0), 0);
    const satuan = Object.values(selected)
      .filter((t) => !dariPaket.has(t.kode))
      .reduce((n, t) => n + (Number(t.tarif) || 0), 0);
    return paketTotal + satuan;
  }, [paketDipilih, selected, dariPaket]);

  function ubah(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function toggleTest(t) {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[t.kode]) delete next[t.kode];
      else next[t.kode] = t;
      return next;
    });
  }

  function togglePaket(p) {
    const kunci = p.kode || p.id;
    setPaketDipilih((prev) => {
      const next = { ...prev };
      if (next[kunci]) delete next[kunci];
      else next[kunci] = p;
      return next;
    });
  }

  async function simpan(e) {
    e.preventDefault();
    if (saving) return;
    if (!items.length) return toast.error("Pilih paket atau pemeriksaan untuk peserta");
    setSaving(true);
    try {
      const res = await buat({
        data: {
          ...form,
          nama_kegiatan: form.nama_kegiatan.trim(),
          items,
        },
      });
      toast.success("Kegiatan dibuat. Lanjutkan dengan mengimpor daftar peserta.");
      navigate({ to: "/kolektif/$kolektifId", params: { kolektifId: res.id } });
    } catch (err) {
      toast.error(err?.message || "Gagal membuat kegiatan");
    } finally {
      setSaving(false);
    }
  }

  if (!boleh) {
    return (
      <div>
        <PageHeader title="MCU & Kolektif Instansi" />
        <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Peran Anda tidak memiliki akses ke halaman ini.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <PageHeader
        title="MCU & Kolektif Instansi"
        description="Pemeriksaan banyak peserta dari satu instansi: impor daftar peserta, order dibuat otomatis, tagihan ke instansi, dan surat semua peserta dalam satu PDF."
        actions={
          bolehBuat && !formBuka ? (
            <Button onClick={() => setFormBuka(true)}>
              <Plus className="h-4 w-4" />
              Kegiatan baru
            </Button>
          ) : null
        }
      />

      {formBuka ? (
        <form onSubmit={simpan} className="space-y-3">
          <Panel
            step="1"
            title="Data kegiatan"
            description="Data ini dipakai sebagai surat pengantar setiap order peserta."
          >
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <Field label="Nama kegiatan" required>
                <Input
                  value={form.nama_kegiatan}
                  onChange={(e) => ubah("nama_kegiatan", e.target.value)}
                  placeholder="Contoh: MCU Pegawai Dinas Kesehatan 2026"
                  required
                />
              </Field>
              <Field
                label="Instansi"
                required
                hint="Daftar instansi diatur di menu Kasir → Master."
              >
                <Select
                  value={form.instansi_id}
                  onChange={(e) => ubah("instansi_id", e.target.value)}
                  required
                >
                  <option value="">— pilih instansi —</option>
                  {instansi.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.nama}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Tanggal pemeriksaan" required>
                <Input
                  type="date"
                  value={form.tanggal}
                  onChange={(e) => ubah("tanggal", e.target.value)}
                  required
                />
              </Field>
              <Field label="Penanggung jawab / dokter pengirim" required>
                <Input
                  value={form.dokter_pengirim}
                  onChange={(e) => ubah("dokter_pengirim", e.target.value)}
                  placeholder="Contoh: dr. Ani (dokter perusahaan) / Bagian SDM"
                  required
                />
              </Field>
              <Field label="Telepon penanggung jawab" required>
                <Input
                  value={form.pengirim_telp}
                  onChange={(e) => ubah("pengirim_telp", e.target.value)}
                  required
                />
              </Field>
              <Field label="Nomor surat permintaan">
                <Input
                  value={form.nomor_surat}
                  onChange={(e) => ubah("nomor_surat", e.target.value)}
                />
              </Field>
              <Field label="Lokasi pengambilan sampel">
                <Input
                  value={form.lokasi_pengambilan}
                  onChange={(e) => ubah("lokasi_pengambilan", e.target.value)}
                  list="lokasi-kolektif"
                />
                <datalist id="lokasi-kolektif">
                  <option value={LOKASI_DEFAULT} />
                  <option value="Di lokasi instansi (pemeriksaan di tempat)" />
                </datalist>
              </Field>
              <Field
                label="Keperluan surat keterangan"
                hint="Dipakai saat surat diterbitkan massal."
              >
                <Input
                  value={form.keperluan}
                  onChange={(e) => ubah("keperluan", e.target.value)}
                  list="keperluan-kolektif"
                />
                <datalist id="keperluan-kolektif">
                  {KEPERLUAN_UMUM.map((k) => (
                    <option key={k} value={k} />
                  ))}
                </datalist>
              </Field>
              <Field label="Catatan">
                <Textarea
                  rows={1}
                  value={form.catatan}
                  onChange={(e) => ubah("catatan", e.target.value)}
                />
              </Field>
            </div>
          </Panel>

          <Panel
            step="2"
            title="Pemeriksaan setiap peserta"
            description="Semua peserta mendapat paket/pemeriksaan yang sama. Pemeriksaan tambahan per orang dapat ditambahkan dari halaman order."
          >
            <PilihPemeriksaan
              tests={tests}
              paket={paket}
              loading={loading}
              selected={selected}
              paketDipilih={paketDipilih}
              dariPaket={dariPaket}
              onToggleTest={toggleTest}
              onTogglePaket={togglePaket}
            />
            <p className="mt-2 text-[12px] text-muted-foreground">
              Terpilih <b>{items.length}</b> pemeriksaan · perkiraan tarif per peserta{" "}
              <b>{rupiah(tarifPeserta)}</b>
            </p>
          </Panel>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setFormBuka(false)}
              disabled={saving}
            >
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Simpan & lanjut impor peserta
            </Button>
          </div>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded border border-border bg-card">
        <table className="w-full text-[12.5px]">
          <thead className="bg-muted/60 text-left text-[11.5px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Tanggal</th>
              <th className="px-3 py-2">Kegiatan</th>
              <th className="px-3 py-2">Instansi</th>
              <th className="px-3 py-2 text-right">Peserta</th>
              <th className="px-3 py-2">Pemeriksaan</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                  <Loader2 className="mr-1 inline h-4 w-4 animate-spin" /> Memuat…
                </td>
              </tr>
            ) : !rows.length ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                  Belum ada kegiatan pemeriksaan kolektif.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="border-t border-border hover:bg-muted/40">
                  <td className="px-3 py-2 whitespace-nowrap">{formatTanggal(r.tanggal)}</td>
                  <td className="px-3 py-2">
                    <Link
                      to="/kolektif/$kolektifId"
                      params={{ kolektifId: r.id }}
                      className="font-semibold text-primary hover:underline"
                    >
                      {r.nama_kegiatan}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{r.instansi_nama}</td>
                  <td className="px-3 py-2 text-right">
                    <Users className="mr-1 inline h-3.5 w-3.5 text-muted-foreground" />
                    {r.jumlah_peserta || 0}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {(r.items || [])
                      .map((it) => it.test_nama)
                      .slice(0, 4)
                      .join(", ")}
                    {(r.items || []).length > 4 ? ` +${r.items.length - 4}` : ""}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
