import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FlaskConical,
  IdCard,
  Info,
  Loader2,
  MessageCircle,
  Phone,
  Save,
  ShieldCheck,
  User,
  UserCheck,
  UserPlus,
  UserRoundPen,
  X,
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
import { AlamatPasien } from "@/components/pasien/AlamatPasien";
import { KartuForm, KotakIkon } from "@/components/pasien/KartuForm";
import {
  KOLOM_ALAMAT,
  ambilAlamat,
  dataAlamat,
  domisiliBeda,
  domisiliKosong,
} from "@/lib/domisili";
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
import { cn } from "@/lib/utils";
import { usiaTeks } from "@/lib/waktu";
import { WILAYAH_DEFAULT } from "@/lib/wilayah";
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
  setuju_kirim_wa: false,
  setuju_kirim_wa_waktu: "",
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
  const alamatKurang =
    !manual &&
    (!form.kecamatan_kode ||
      !form.desa_kode ||
      (domisiliBeda(form) && (!form.domisili_kecamatan_kode || !form.domisili_desa_kode)));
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
      toast.error("Lengkapi pilihan kecamatan dan desa/kelurahan (KTP dan domisili)");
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
        ...dataAlamat({ ...form, alamat_jalan: jalan }, "", manual),
        ...(domisiliBeda(form)
          ? { domisili_sama: false, ...dataAlamat(form, "domisili_", manual) }
          : domisiliKosong()),
        no_hp: form.no_hp || "",
        // Persetujuan kirim hasil via WhatsApp (UU PDP): hanya bila No. HP diisi.
        setuju_kirim_wa: !!form.no_hp && !!form.setuju_kirim_wa,
        setuju_kirim_wa_waktu:
          form.no_hp && form.setuju_kirim_wa
            ? form.setuju_kirim_wa_waktu || new Date().toISOString()
            : "",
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
          className="flex max-h-[92vh] w-[95vw] max-w-[1040px] flex-col gap-0 overflow-hidden rounded-2xl border-0 p-0 [&>button.absolute]:hidden"
          onInteractOutside={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          <DialogHeader className="relative shrink-0 space-y-0 overflow-hidden bg-gradient-to-r from-[#0b4f8a] via-[#0f6cbd] to-[#1d8fe0] px-6 py-4 pr-14 text-left text-white">
            <span
              aria-hidden
              className="pointer-events-none absolute -right-16 -top-24 h-64 w-96 rounded-full bg-white/10 blur-2xl"
            />
            <div className="relative flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30">
                {dasar ? <UserRoundPen className="h-7 w-7" /> : <UserPlus className="h-7 w-7" />}
              </span>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-[22px] font-bold leading-tight text-white">
                  {dasar ? `Ubah Pasien · ${dasar.no_rm || ""}` : "Pasien Baru"}
                </DialogTitle>
                <DialogDescription className="text-[13px] text-white/85">
                  {dasar
                    ? "Perbarui identitas pasien. Mulai dari NIK."
                    : "Lengkapi identitas pasien untuk pendaftaran. Mulai dari NIK."}
                </DialogDescription>
              </div>
              <div className="hidden items-center gap-2.5 border-l border-white/25 pl-4 md:flex">
                <FlaskConical className="h-8 w-8 text-white/90" />
                <div className="leading-tight">
                  <p className="text-[16px] font-bold">LIS Labkes</p>
                  <p className="text-[11px] text-white/80">UPTD Laboratorium Kesehatan</p>
                  <p className="text-[11px] text-white/80">Kabupaten Purwakarta</p>
                </div>
              </div>
            </div>
            <button
              type="button"
              aria-label="Tutup"
              onClick={mintaTutup}
              className="absolute right-3 top-3 rounded-full p-1.5 text-white/90 hover:bg-white/15 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/60"
            >
              <X className="h-5 w-5" />
            </button>
          </DialogHeader>

          <div
            ref={gulirRef}
            className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/80 px-6 py-5"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-4">
                <KartuForm
                  ikon={User}
                  judul="Identitas Pasien"
                  aksi={
                    dasar?.no_rm ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        No. RM <b className="tnum">{dasar.no_rm}</b>
                      </span>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        No. RM dibuat otomatis
                      </span>
                    )
                  }
                >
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
                            Hasil pemeriksaan dikirim ke SATUSEHAT berdasarkan NIK. Pastikan sama
                            persis dengan KTP atau Kartu Keluarga. Untuk anak, gunakan NIK anak di
                            KK.
                          </PopoverContent>
                        </Popover>
                      </span>
                    }
                    required
                  >
                    <KotakIkon ikon={IdCard}>
                      <Input
                        id="pasien-nik"
                        value={form.nik}
                        inputMode="numeric"
                        placeholder="16 digit NIK"
                        onChange={(e) => ubahNik(e.target.value)}
                      />
                    </KotakIkon>
                    <span className="mt-1 flex items-start justify-between gap-2 text-[11px]">
                      <span className="text-muted-foreground">
                        Wajib, sesuai KTP/KK (16 digit angka)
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

                  <Field label="Nama Lengkap" required>
                    <KotakIkon ikon={User}>
                      <Input
                        id="pasien-nama"
                        value={form.nama}
                        className="uppercase placeholder:normal-case"
                        placeholder="Masukkan nama lengkap sesuai KTP"
                        onChange={(e) => set("nama", rapikanNama(e.target.value))}
                        onBlur={() => set("nama", rapikanNama(form.nama).trim())}
                      />
                    </KotakIkon>
                    {form.nama.trim() ? (
                      <span className="mt-1 block rounded border border-dashed border-border bg-muted/50 px-2 py-1 text-[12px]">
                        <span className="text-muted-foreground">Nama pada dokumen: </span>
                        <b className="font-semibold text-foreground">{namaBersapaan(form)}</b>
                      </span>
                    ) : null}
                  </Field>

                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Tanggal Lahir" required>
                      <TanggalLahirField
                        value={form.tgl_lahir || ""}
                        dariNik={dariNik}
                        onChange={(v) => {
                          setDariNik(false);
                          set("tgl_lahir", v);
                        }}
                      />
                    </Field>
                    <div className="block">
                      <span className="mb-1 block text-[12px] font-semibold text-foreground">
                        Jenis Kelamin<span className="ml-0.5 text-red-600">*</span>
                      </span>
                      <div
                        role="radiogroup"
                        aria-label="Jenis kelamin"
                        className="grid grid-cols-2 gap-1.5"
                      >
                        {[
                          ["L", "Laki-laki"],
                          ["P", "Perempuan"],
                        ].map(([v, label]) => (
                          <button
                            key={v}
                            type="button"
                            role="radio"
                            aria-checked={form.jenis_kelamin === v}
                            onClick={() => {
                              setDariNik(false);
                              set("jenis_kelamin", v);
                            }}
                            className={cn(
                              "h-10 rounded-md border text-[13px] font-semibold transition-colors",
                              form.jenis_kelamin === v
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-input bg-white hover:bg-muted"
                            )}
                          >
                            <span className="tnum mr-1 font-bold">{v}</span>
                            <span className="font-normal">{label}</span>
                          </button>
                        ))}
                      </div>
                      {dariNik && form.jenis_kelamin ? (
                        <span className="mt-1 block text-[11px] text-muted-foreground">
                          Dari NIK — cek lagi
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {dewasa ? (
                    <Field label="Status perkawinan" required hint="Untuk sapaan Ny./Nn.">
                      <div
                        role="radiogroup"
                        aria-label="Status perkawinan"
                        className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
                      >
                        {STATUS_KAWIN.map((v) => (
                          <button
                            key={v}
                            type="button"
                            role="radio"
                            aria-checked={form.status_perkawinan === v}
                            onClick={() => set("status_perkawinan", v)}
                            className={cn(
                              "h-10 rounded-md border text-[13px] font-semibold transition-colors",
                              form.status_perkawinan === v
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-input bg-white hover:bg-muted"
                            )}
                          >
                            {LABEL_STATUS_KAWIN[v]}
                          </button>
                        ))}
                      </div>
                    </Field>
                  ) : null}
                </KartuForm>

                <KartuForm ikon={Phone} judul="Kontak">
                  <span className="mb-1 block text-[12px] font-semibold text-foreground">
                    Nomor WhatsApp
                  </span>
                  <div className="flex gap-2">
                    <KotakIkon ikon={MessageCircle} className="flex-1">
                      <Input
                        value={form.no_hp}
                        inputMode="tel"
                        placeholder="Contoh: 0812xxxxxxxx"
                        onChange={(e) => set("no_hp", normalisasiHp(e.target.value))}
                      />
                    </KotakIkon>
                    <button
                      type="button"
                      disabled={!waLink}
                      onClick={() => window.open(waLink, "_blank", "noopener,noreferrer")}
                      title={
                        waLink
                          ? `Buka WhatsApp ${waLink.split("/").pop()}`
                          : "Isi No. HP yang valid dahulu"
                      }
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 text-[13px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Cek WA
                    </button>
                  </div>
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
                  <label
                    className={cn(
                      "mt-1 flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-[12px]",
                      form.no_hp && !hpSalah
                        ? "border-emerald-200 bg-emerald-50/60"
                        : "border-border bg-muted/40 text-muted-foreground"
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]"
                      disabled={!form.no_hp || !!hpSalah}
                      checked={!!form.setuju_kirim_wa && !!form.no_hp}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          setuju_kirim_wa: e.target.checked,
                          setuju_kirim_wa_waktu: e.target.checked ? f.setuju_kirim_wa_waktu : "",
                        }))
                      }
                    />
                    <span>
                      <b className="block text-[13px] font-semibold text-foreground">
                        Pasien setuju hasil dikirim melalui WhatsApp ke nomor ini.
                      </b>
                      Tanyakan langsung ke pasien; bila tidak setuju, hasil hanya diambil di loket.
                      {form.setuju_kirim_wa && form.setuju_kirim_wa_waktu ? (
                        <span className="tnum block text-[11px] text-muted-foreground">
                          Dicatat {formatTanggal(form.setuju_kirim_wa_waktu)}
                        </span>
                      ) : null}
                    </span>
                  </label>
                </KartuForm>
              </div>

              <div className="space-y-3">
                <AlamatPasien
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
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-primary/40 bg-white px-2.5 text-[12px] font-semibold text-primary shadow-sm hover:bg-sky-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Salin dari Keluarga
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

          <DialogFooter className="shrink-0 items-center gap-3 border-t border-border bg-white px-6 py-4">
            <Button
              variant="outline"
              className="h-11 min-w-[120px] text-[14px]"
              onClick={mintaTutup}
            >
              Batal
            </Button>
            {duplikat?.length ? (
              <Button
                variant="secondary"
                className="h-11 text-[14px]"
                disabled={belumLengkap}
                onClick={() => cobaSimpan(true)}
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Tetap buat baru
              </Button>
            ) : (
              <Button
                className="h-11 min-w-[140px] gap-2 text-[14px]"
                disabled={belumLengkap}
                onClick={() => cobaSimpan(false)}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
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
          // Alamat tinggal keluarga (domisili bila ada) → blok yang sedang diisi.
          setForm((f) => {
            const sumber = ambilAlamat(p, domisiliBeda(p) ? "domisili_" : "");
            const awalan = domisiliBeda(f) ? "domisili_" : "";
            const isi = {};
            for (const k of KOLOM_ALAMAT) {
              const wilayahAtas = /^(provinsi|kabupaten)/.test(k);
              isi[awalan + k] = sumber[k] || (wilayahAtas ? f[awalan + k] || "" : "");
            }
            return { ...f, ...isi, no_hp: p.no_hp || f.no_hp };
          });
          toast.success(`Alamat & no. HP disalin dari ${p.nama}`);
        }}
      />
    </>
  );
}
