import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Info,
  Loader2,
  MessageCircle,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import { cariDuplikatFn, cariPasienNikFn, cekNikSatusehatFn, simpanData } from "@/lib/server-fns";
import { StatusNikSatusehat } from "@/components/pasien/StatusNikSatusehat";
import { SalinKontakDialog } from "@/components/pasien/SalinKontakDialog";
import { AlamatFields } from "@/components/pasien/AlamatFields";
import { TanggalLahirField } from "@/components/pasien/TanggalLahirField";
import {
  LABEL_STATUS_KAWIN,
  STATUS_KAWIN,
  digitHp,
  formatHp,
  hpValid,
  jkDariNik,
  namaBersapaan,
  nikCocokLahir,
  nikValid,
  normalisasiHp,
  normalisasiNik,
  perluStatusKawin,
  pesanTanggalLahir,
  prefiksUmum,
  rapikanNama,
  tglLahirDariNik,
  validasiPasien,
} from "@/lib/pasien";
import { formatTanggal, tautanWa } from "@/lib/format";
import { usiaTeks } from "@/lib/waktu";
import { WILAYAH_DEFAULT, gabungAlamat } from "@/lib/wilayah";
import { rapikanAlamat, rapikanJalan } from "@/lib/jalan";

const KOSONG = {
  nik: "",
  nama: "",
  tgl_lahir: "",
  jenis_kelamin: "",
  status_perkawinan: "",
  alamat: "",
  alamat_jalan: "",
  rt: "",
  rw: "",
  ...WILAYAH_DEFAULT,
  kecamatan_kode: "",
  kecamatan: "",
  desa_kode: "",
  desa: "",
  no_hp: "",
};

export function PatientSheet({ open, onOpenChange, patient, onSaved, onPick }) {
  const simpan = useServerFn(simpanData);
  const cari = useServerFn(cariDuplikatFn);
  const cekNikServer = useServerFn(cariPasienNikFn);
  const cekMpi = useServerFn(cekNikSatusehatFn);
  const [form, setForm] = useState(KOSONG);
  const [duplikat, setDuplikat] = useState(null);
  const [salin, setSalin] = useState(false);
  const [manual, setManual] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dariNik, setDariNik] = useState(false);
  const [dasar, setDasar] = useState(patient || null);
  const [temuan, setTemuan] = useState(null);
  const [cekNik, setCekNik] = useState(false);
  /** Hasil cek NIK ke MPI SATUSEHAT: { nik, memuat, hasil }. */
  const [mpi, setMpi] = useState({ nik: "", memuat: false, hasil: null });
  const [awal, setAwal] = useState("");
  const [tanyaTutup, setTanyaTutup] = useState(false);
  const [infoNik, setInfoNik] = useState(false);
  const gulirRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setDuplikat(null);
    setManual(false);
    setDariNik(false);
    setTemuan(null);
    setCekNik(false);
    setTanyaTutup(false);
    setDasar(patient || null);
    const isi = patient
      ? {
          ...KOSONG,
          ...patient,
          nama: rapikanNama(patient.nama).trim(),
          alamat_jalan: rapikanAlamat(patient.alamat_jalan || ""),
          no_hp: normalisasiHp(patient.no_hp),
        }
      : KOSONG;
    setForm(isi);
    setAwal(JSON.stringify(isi));
    if (!patient) {
      const t = setTimeout(() => document.getElementById("pasien-nik")?.focus(), 180);
      return () => clearTimeout(t);
    }
  }, [open, patient]);

  // Begitu NIK 16 digit lengkap, cek ke database (pasien terhapus diabaikan).
  useEffect(() => {
    if (!open) return;
    if (String(form.nik || "").length !== 16) {
      setTemuan(null);
      setCekNik(false);
      return;
    }
    let batal = false;
    setCekNik(true);
    const t = setTimeout(async () => {
      try {
        const p = await cekNikServer({ data: { nik: form.nik } });
        if (!batal) setTemuan(p || null);
      } catch {
        if (!batal) setTemuan(null);
      } finally {
        if (!batal) setCekNik(false);
      }
    }, 300);
    return () => {
      batal = true;
      clearTimeout(t);
    };
  }, [open, form.nik]);

  // NIK 16 digit valid: cek juga ke Master Patient Index SATUSEHAT (baca saja).
  useEffect(() => {
    const nik = String(form.nik || "");
    if (!open || nik.length !== 16 || !nikValid(nik)) {
      setMpi({ nik: "", memuat: false, hasil: null });
      return;
    }
    let batal = false;
    setMpi({ nik, memuat: true, hasil: null });
    const t = setTimeout(async () => {
      try {
        const hasil = await cekMpi({ data: { nik } });
        if (!batal) setMpi({ nik, memuat: false, hasil });
      } catch (err) {
        if (!batal) {
          setMpi({ nik, memuat: false, hasil: { status: "gagal", pesan: err?.message || "" } });
        }
      }
    }, 400);
    return () => {
      batal = true;
      clearTimeout(t);
    };
  }, [open, form.nik, cekMpi]);

  /** Pakai pasien lama: pilih untuk pendaftaran, atau buka detailnya. */
  function pakaiPasien(p) {
    if (onPick) {
      onPick(p);
      onOpenChange(false);
      return;
    }
    perbarui(p);
  }

  /** Ubah data pasien lama yang ditemukan (No. HP/alamat). */
  function perbarui(p) {
    setDasar(p);
    setTemuan(null);
    setDuplikat(null);
    setManual(false);
    setForm({
      ...KOSONG,
      ...p,
      nama: rapikanNama(p.nama).trim(),
      alamat_jalan: rapikanAlamat(p.alamat_jalan || ""),
      no_hp: normalisasiHp(p.no_hp),
    });
    if (gulirRef.current) gulirRef.current.scrollTop = 0;
    toast.success(`Ubah data ${p.no_rm || ""} — perbarui No. HP/alamat lalu simpan`);
  }

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  /** NIK 16 digit: isi tanggal lahir & jenis kelamin yang masih kosong. */
  function ubahNik(raw) {
    const nik = normalisasiNik(raw);
    // NIK lengkap: pindahkan kursor ke kolom berikutnya (Nama), urut dari atas ke bawah.
    if (String(form.nik || "").length < 16 && nik.length === 16) {
      setTimeout(() => document.getElementById("pasien-nama")?.focus(), 60);
    }
    const tgl = tglLahirDariNik(nik);
    if (!tgl) {
      set("nik", nik);
      return;
    }
    const isiTgl = !form.tgl_lahir;
    const isiJk = !form.jenis_kelamin;
    setForm((f) => ({
      ...f,
      nik,
      tgl_lahir: f.tgl_lahir || tgl,
      jenis_kelamin: f.jenis_kelamin || jkDariNik(nik),
    }));
    if (isiTgl || isiJk) setDariNik(true);
  }

  function setPatch(patch) {
    setForm((f) => ({ ...f, ...patch }));
  }

  const nikDigit = String(form.nik || "").replace(/\D/g, "").length;
  const nikSalah = nikDigit > 0 && nikDigit < 16;
  const nikPeringatan =
    nikDigit === 16 && !nikCocokLahir(form.nik, form.tgl_lahir, form.jenis_kelamin);
  const tanggalSalah = Boolean(pesanTanggalLahir(form.tgl_lahir));
  const dewasa = perluStatusKawin(form.tgl_lahir);
  const statusKurang = dewasa && !STATUS_KAWIN.includes(form.status_perkawinan);

  const hpDigit = digitHp(form.no_hp);
  const hpSalah = !hpDigit
    ? ""
    : !form.no_hp.startsWith("08")
      ? "No. HP harus diawali 08"
      : hpDigit < 10 || hpDigit > 13
        ? `No. HP harus 10–13 digit (sekarang ${hpDigit} digit)`
        : "";
  const hpPeringatan = !hpSalah && hpDigit >= 4 && !prefiksUmum(form.no_hp);
  const waLink = hpDigit && hpValid(form.no_hp) ? tautanWa(form.no_hp) : "";
  const alamatKurang = !manual && (!form.kecamatan_kode || !form.desa_kode);
  const nikTerpakai = Boolean(temuan && temuan.id !== dasar?.id);
  const kotor = JSON.stringify(form) !== awal;
  const belumLengkap =
    saving ||
    nikTerpakai ||
    !hpValid(form.no_hp) ||
    !nikValid(form.nik) ||
    !form.tgl_lahir ||
    tanggalSalah ||
    statusKurang ||
    alamatKurang;

  /** Tutup lewat Batal/X/Esc — tanya dulu bila masih ada isian belum disimpan. */
  function mintaTutup() {
    if (saving) return;
    if (!kotor) {
      onOpenChange(false);
      return;
    }
    setTanyaTutup(true);
  }

  async function cobaSimpan(paksa = false) {
    if (temuan && temuan.id !== dasar?.id) {
      toast.error("NIK sudah terdaftar atas nama pasien lain — gunakan “Pakai pasien ini”");
      return;
    }
    const salah = validasiPasien(form);
    if (salah.length) {
      toast.error(salah[0]);
      return;
    }
    if (alamatKurang) {
      toast.error("Lengkapi pilihan kecamatan dan desa/kelurahan");
      return;
    }
    setSaving(true);
    try {
      if (!dasar && !paksa) {
        const mirip = await cari({
          data: { nama: form.nama, nik: form.nik, tgl_lahir: form.tgl_lahir },
        });
        if (mirip?.length) {
          setDuplikat(mirip);
          return;
        }
      }
      const jalan = rapikanJalan(form.alamat_jalan);
      const data = {
        nik: form.nik,
        nama: rapikanNama(form.nama).trim(),
        tgl_lahir: form.tgl_lahir,
        jenis_kelamin: form.jenis_kelamin,
        status_perkawinan: dewasa ? form.status_perkawinan || "" : "",
        alamat: manual
          ? rapikanAlamat(form.alamat)
          : gabungAlamat({ ...form, alamat_jalan: jalan }),
        alamat_jalan: jalan,
        rt: form.rt || "",
        rw: form.rw || "",
        provinsi_kode: form.provinsi_kode || "",
        provinsi: form.provinsi || "",
        kabupaten_kode: form.kabupaten_kode || "",
        kabupaten: form.kabupaten || "",
        kecamatan_kode: form.kecamatan_kode || "",
        kecamatan: form.kecamatan || "",
        desa_kode: form.desa_kode || "",
        desa: form.desa || "",
        no_hp: form.no_hp || "",
      };
      const mpiCocok = mpi.nik === form.nik && mpi.hasil?.status === "ditemukan" && mpi.hasil.ihs;
      if (mpiCocok) data.ihs_patient_id = mpi.hasil.ihs;
      else if (dasar && dasar.nik !== form.nik) data.ihs_patient_id = "";
      const res = await simpan({
        data: { tabel: "Patient", aksi: dasar ? "update" : "create", id: dasar?.id, data },
      });
      toast.success(
        dasar ? "Data pasien diperbarui" : `Pasien tersimpan · ${res.record?.no_rm || ""}`
      );
      onSaved?.(res.record || { ...data, id: res.id });
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan data pasien");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (o) onOpenChange(true);
          else mintaTutup();
        }}
      >
        <DialogContent
          className="flex max-h-[90vh] w-[95vw] max-w-[900px] flex-col gap-0 overflow-hidden p-0"
          onInteractOutside={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          <DialogHeader className="shrink-0 border-b border-border px-5 py-3 pr-12">
            <DialogTitle className="text-[15px]">
              {dasar ? `Ubah pasien · ${dasar.no_rm || ""}` : "Pasien baru"}
            </DialogTitle>
            <DialogDescription className="text-[12px]">
              Mulai dari NIK.
            </DialogDescription>
          </DialogHeader>

          <div ref={gulirRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {dasar?.no_rm ? (
              <div className="flex items-center gap-2 rounded border border-teal-200 bg-teal-50 px-2 py-1.5 text-[12px] text-teal-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Nomor rekam medis <b className="tnum">{dasar.no_rm}</b>
              </div>
            ) : (
              <p className="rounded border border-dashed border-border px-2 py-1.5 text-[12px] text-muted-foreground">
                No. RM dibuat otomatis saat disimpan.
              </p>
            )}

            <Field
              label={
                <span className="inline-flex items-center gap-1">
                  NIK
                  <Popover open={infoNik} onOpenChange={setInfoNik}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        aria-label="Penjelasan NIK untuk SATUSEHAT"
                        onMouseEnter={() => setInfoNik(true)}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setInfoNik((v) => !v);
                        }}
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-primary"
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="start"
                      className="w-[300px] p-3 text-[12px] leading-snug"
                      onMouseLeave={() => setInfoNik(false)}
                    >
                      Hasil pemeriksaan dikirim ke SATUSEHAT berdasarkan NIK. Pastikan sama persis
                      dengan KTP atau Kartu Keluarga. Untuk anak, gunakan NIK anak di KK.
                    </PopoverContent>
                  </Popover>
                </span>
              }
              required
            >
              <Input
                id="pasien-nik"
                value={form.nik}
                inputMode="numeric"
                placeholder="16 digit NIK"
                onChange={(e) => ubahNik(e.target.value)}
              />
              <span className="mt-1 flex items-start justify-between gap-2 text-[11px]">
                <span className="text-muted-foreground">
                  Wajib, sesuai KTP/KK
                </span>
                <span
                  className={`tnum shrink-0 font-semibold ${
                    nikDigit === 16 ? "text-emerald-600" : "text-muted-foreground"
                  }`}
                >
                  {nikDigit}/16
                </span>
              </span>
              {nikSalah ? (
                <span className="mt-0.5 block text-[11px] font-semibold text-red-600">
                  NIK harus 16 digit (sekarang {nikDigit} digit)
                </span>
              ) : null}
              {nikPeringatan ? (
                <span className="mt-0.5 block text-[11px] font-semibold text-yellow-700">
                  NIK tidak cocok dengan tanggal lahir/jenis kelamin, cek lagi
                </span>
              ) : null}
            </Field>

            {cekNik ? (
              <p className="flex items-center gap-1.5 rounded border border-border bg-muted/60 px-2 py-1.5 text-[12px] text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Memeriksa NIK ke data pasien…
              </p>
            ) : null}

            {mpi.nik && mpi.nik === form.nik ? (
              <StatusNikSatusehat memuat={mpi.memuat} hasil={mpi.hasil} />
            ) : null}

            {temuan && temuan.id !== dasar?.id ? (
              <div className="rounded border-2 border-sky-400 bg-sky-50 p-3">
                <p className="flex items-center gap-1.5 text-[13px] font-bold text-sky-900">
                  <UserCheck className="h-4 w-4" />
                  Pasien lama ditemukan
                </p>
                <div className="mt-1.5 space-y-0.5 text-[12px] text-sky-900">
                  <p>
                    <span className="tnum font-bold">{temuan.no_rm || "—"}</span> ·{" "}
                    {namaBersapaan(temuan)}
                  </p>
                  <p className="tnum">
                    {formatTanggal(temuan.tgl_lahir)} · {usiaTeks(temuan.tgl_lahir)}
                  </p>
                  <p>{temuan.alamat || "Alamat belum diisi"}</p>
                  <p>
                    Kunjungan terakhir:{" "}
                    <b>
                      {temuan.kunjungan_terakhir
                        ? formatTanggal(temuan.kunjungan_terakhir)
                        : "belum pernah"}
                    </b>
                  </p>
                </div>
                {dasar ? (
                  <p className="mt-1.5 rounded border border-red-300 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700">
                    NIK ini milik pasien lain — tidak dapat disimpan.
                  </p>
                ) : null}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    className="h-8 gap-1.5 text-[12px]"
                    onClick={() => pakaiPasien(temuan)}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Pakai pasien ini
                  </Button>
                  <button
                    type="button"
                    onClick={() => perbarui(temuan)}
                    className="rounded border border-sky-300 bg-white px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    Perbarui data
                  </button>
                </div>
              </div>
            ) : null}

            {nikDigit === 16 && !cekNik && !temuan && !dasar ? (
              <p className="flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[12px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                NIK belum terdaftar — pasien baru
              </p>
            ) : null}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3">
                <h3 className="text-[13px] font-bold text-foreground">Identitas</h3>

                <Field label="Nama lengkap" required hint="Sesuai KTP">
                  <Input
                    id="pasien-nama"
                    value={form.nama}
                    className="uppercase"
                    onChange={(e) => set("nama", rapikanNama(e.target.value))}
                    onBlur={() => set("nama", rapikanNama(form.nama).trim())}
                  />
                  {form.nama.trim() ? (
                    <span className="mt-1 block rounded border border-dashed border-border bg-muted/50 px-2 py-1 text-[12px]">
                      <span className="text-muted-foreground">Nama pada dokumen: </span>
                      <b className="font-semibold text-foreground">{namaBersapaan(form)}</b>
                    </span>
                  ) : null}
                </Field>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Tanggal lahir" required>
                    <TanggalLahirField
                      value={form.tgl_lahir || ""}
                      dariNik={dariNik}
                      onChange={(v) => {
                        setDariNik(false);
                        set("tgl_lahir", v);
                      }}
                    />
                  </Field>
                  <Field label="Jenis kelamin" required>
                    <select
                      className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
                      value={form.jenis_kelamin}
                      onChange={(e) => {
                        setDariNik(false);
                        set("jenis_kelamin", e.target.value);
                      }}
                    >
                      <option value="">— Pilih —</option>
                      <option value="L">Laki-laki</option>
                      <option value="P">Perempuan</option>
                    </select>
                  </Field>
                </div>

                {dewasa ? (
                  <Field
                    label="Status perkawinan"
                    required
                    hint="Untuk sapaan Ny./Nn."
                  >
                    <select
                      className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
                      value={form.status_perkawinan || ""}
                      onChange={(e) => set("status_perkawinan", e.target.value)}
                    >
                      <option value="">— Pilih status perkawinan —</option>
                      {STATUS_KAWIN.map((s) => (
                        <option key={s} value={s}>
                          {LABEL_STATUS_KAWIN[s]}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : null}

                <div className="space-y-2 rounded-lg border border-border bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-[12px] font-bold text-foreground">Kontak</h4>
                    <button
                      type="button"
                      disabled={!waLink}
                      onClick={() => window.open(waLink, "_blank", "noopener,noreferrer")}
                      title={
                        waLink
                          ? `Buka WhatsApp ${waLink.split("/").pop()}`
                          : "Isi No. HP yang valid dahulu"
                      }
                      className="inline-flex items-center gap-1 rounded border border-border bg-white px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <MessageCircle className="h-3 w-3" />
                      Cek WA
                    </button>
                  </div>
                  <Input
                    value={form.no_hp}
                    inputMode="tel"
                    placeholder="08xxxxxxxxxx"
                    onChange={(e) => set("no_hp", normalisasiHp(e.target.value))}
                  />
                  <span className="block text-[11px] text-muted-foreground">
                    Nomor untuk dihubungi / kirim hasil
                  </span>
                  {hpDigit ? (
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px]">
                      <span className="tnum text-muted-foreground">{hpDigit} digit</span>
                      <span className="tnum font-semibold text-foreground">
                        {formatHp(form.no_hp)}
                      </span>
                    </div>
                  ) : null}
                  {hpSalah ? (
                    <p className="text-[11px] font-semibold text-red-600">{hpSalah}</p>
                  ) : null}
                  {hpPeringatan ? (
                    <p className="text-[11px] font-semibold text-yellow-700">
                      Prefiks tidak umum, cek lagi nomornya
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-3">
                <AlamatFields
                  form={form}
                  set={set}
                  setPatch={setPatch}
                  alamatLama={dasar?.alamat}
                  manual={manual}
                  setManual={setManual}
                  aksi={
                    <button
                      type="button"
                      onClick={() => setSalin(true)}
                      className="inline-flex items-center gap-1 rounded border border-border bg-white px-1.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-accent"
                    >
                      <Copy className="h-3 w-3" />
                      Salin dari keluarga
                    </button>
                  }
                />
              </div>
            </div>

            {duplikat?.length ? (
              <div className="rounded border border-yellow-300 bg-yellow-50 p-2.5">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold text-yellow-900">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Kemungkinan pasien sudah terdaftar
                </p>
                <ul className="mt-1.5 space-y-1">
                  {duplikat.map((d) => (
                    <li
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded border border-yellow-200 bg-white px-2 py-1"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-semibold">{d.nama}</span>
                        <span className="tnum block text-[11px] text-muted-foreground">
                          {d.no_rm} · {formatTanggal(d.tgl_lahir)} · {d.jenis_kelamin}
                        </span>
                      </span>
                      {onPick ? (
                        <button
                          type="button"
                          className="shrink-0 rounded border border-teal-300 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800"
                          onClick={() => {
                            onPick(d);
                            onOpenChange(false);
                          }}
                        >
                          Pakai data ini
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-[11px] text-yellow-900">
                  Periksa kembali sebelum membuat rekam medis baru.
                </p>
              </div>
            ) : null}
          </div>

          <DialogFooter className="shrink-0 items-center gap-2 border-t border-border px-5 py-3">
            <Button variant="outline" size="sm" onClick={mintaTutup}>
              Batal
            </Button>
            {duplikat?.length ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={belumLengkap}
                onClick={() => cobaSimpan(true)}
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Tetap buat baru
              </Button>
            ) : (
              <Button size="sm" disabled={belumLengkap} onClick={() => cobaSimpan(false)}>
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Simpan
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={tanyaTutup} onOpenChange={setTanyaTutup}>
        <AlertDialogContent className="max-w-[400px]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[15px]">Buang isian pasien?</AlertDialogTitle>
            <AlertDialogDescription className="text-[13px]">
              Masih ada isian yang belum disimpan. Kalau ditutup sekarang, isian itu hilang.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-[13px]">Lanjut mengisi</AlertDialogCancel>
            <AlertDialogAction
              className="text-[13px]"
              onClick={() => {
                setTanyaTutup(false);
                onOpenChange(false);
              }}
            >
              Buang isian
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <SalinKontakDialog
        open={salin}
        onOpenChange={setSalin}
        onPick={(p) => {
          setForm((f) => ({
            ...f,
            alamat: p.alamat || f.alamat,
            alamat_jalan: p.alamat_jalan || "",
            rt: p.rt || "",
            rw: p.rw || "",
            provinsi_kode: p.provinsi_kode || f.provinsi_kode,
            provinsi: p.provinsi || f.provinsi,
            kabupaten_kode: p.kabupaten_kode || f.kabupaten_kode,
            kabupaten: p.kabupaten || f.kabupaten,
            kecamatan_kode: p.kecamatan_kode || "",
            kecamatan: p.kecamatan || "",
            desa_kode: p.desa_kode || "",
            desa: p.desa || "",
            no_hp: p.no_hp || f.no_hp,
          }));
          toast.success(`Alamat & no. HP disalin dari ${p.nama}`);
        }}
      />
    </>
  );
}