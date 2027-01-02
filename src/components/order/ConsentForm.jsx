import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Ban,
  Check,
  Copy,
  Hand,
  Loader2,
  Maximize2,
  Minimize2,
  PenLine,
  RotateCw,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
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
import { Field, Input } from "@/components/common/Field";
import { SignaturePad } from "@/components/signature/SignaturePad";
import { simpanPersetujuanFn } from "@/lib/server-fns";
import { daftarAktif } from "@/lib/lab-api";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { formatJamMenit, formatTanggalWaktu } from "@/lib/format";
import { tanggalJakarta } from "@/lib/waktu";
import { cn } from "@/lib/utils";
import {
  HUBUNGAN,
  JENIS_TINDAKAN,
  POIN_PENJELASAN,
  infoTindakan,
  persetujuanMencakup,
  teksPernyataan,
  tindakanOrder,
  umurTahun,
} from "@/lib/persetujuan";

// Cara pasien menyatakan keputusan: klik tombol (bawaan) atau tanda tangan di layar.
// Pilihan terakhir diingat per perangkat.
const KUNCI_METODE = "lis.persetujuan.metode";

function metodeTersimpan() {
  try {
    return localStorage.getItem(KUNCI_METODE) === "ttd" ? "ttd" : "klik";
  } catch {
    return "klik";
  }
}

/** Tombol besar yang diklik pasien/wali sebagai pengganti tanda tangan. */
function TombolKlik({ menolak, dipilih, disabled, nama, onKlik, besar }) {
  return (
    <button
      type="button"
      aria-pressed={dipilih}
      disabled={disabled}
      onClick={onKlik}
      className={cn(
        "flex w-full flex-col items-center justify-center gap-1 rounded-lg border-2 px-4 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        besar ? "min-h-0 flex-1 py-4" : "min-h-[96px] py-4",
        dipilih
          ? menolak
            ? "border-red-600 bg-red-600 text-white"
            : "border-emerald-600 bg-emerald-600 text-white"
          : menolak
            ? "border-red-500 bg-red-50 text-red-800"
            : "border-emerald-500 bg-emerald-50 text-emerald-900",
      )}
    >
      <span
        className={cn("flex items-center gap-2 font-bold", besar ? "text-[24px]" : "text-[17px]")}
      >
        {dipilih ? <Check className="h-6 w-6" /> : <Hand className="h-6 w-6" />}
        {menolak ? "Saya MENOLAK" : "Saya SETUJU"}
      </span>
      <span className={besar ? "text-[15px]" : "text-[12px]"}>
        {dipilih
          ? `Sudah diklik atas nama ${nama || "—"} · klik lagi untuk membatalkan`
          : "Klik di sini setelah membaca pernyataan di atas"}
      </span>
    </button>
  );
}

function awalForm({ order, consent, specimens }) {
  const perlu = tindakanOrder(specimens || []);
  // Tindakan invasif didahulukan; penampungan mandiri hanya bila memang satu-satunya.
  const kodeAwal = perlu.find((k) => infoTindakan(k).wajib_tertulis) || perlu[0] || "darah_vena";
  const umur = umurTahun(order?.tgl_lahir);
  const anak = umur != null && umur < 18;
  if (consent) {
    return {
      status: consent.status || "setuju",
      jenis_tindakan_kode: consent.jenis_tindakan_kode || kodeAwal,
      // Ubah persetujuan = jelaskan ulang & tanda tangan ulang: centang dimulai kosong.
      poin: [],
      nama_penandatangan: consent.nama_penandatangan || "",
      hubungan_dengan_pasien: consent.hubungan_dengan_pasien || "Pasien sendiri",
      identitas_wali: consent.identitas_wali || "",
      saksi: consent.saksi || "",
      alasan_menolak: consent.alasan_menolak || "",
    };
  }
  return {
    status: "setuju",
    jenis_tindakan_kode: kodeAwal,
    poin: [],
    nama_penandatangan: anak ? "" : order?.nama_pasien || "",
    hubungan_dengan_pasien: anak ? "Orang tua/wali" : "Pasien sendiri",
    identitas_wali: "",
    saksi: "",
    alasan_menolak: "",
  };
}

/** Teks pernyataan yang dibaca pasien sebelum menandatangani. */
function Pernyataan({ paragraf }) {
  return (
    <div className="space-y-1.5 rounded border border-slate-300 bg-slate-50 p-3 text-[14px] leading-relaxed text-slate-900">
      {paragraf.map((p, i) => (
        <p key={i} className={i === paragraf.length - 1 ? "pt-1 font-semibold" : ""}>
          {p}
        </p>
      ))}
    </div>
  );
}

export function ConsentForm({ open, onOpenChange, order, consent, specimens, onSaved }) {
  const simpanFn = useServerFn(simpanPersetujuanFn);
  const { user } = useAuth();
  const padRef = useRef(null);
  const [form, setForm] = useState(() => awalForm({ order, consent, specimens }));
  const [ttd, setTtd] = useState({ kosong: true, cukup: false });
  const [metode, setMetode] = useState(metodeTersimpan);
  // Isi pernyataan yang sudah diklik pasien; batal sendiri bila isi/penandatangan berubah.
  const [klikUntuk, setKlikUntuk] = useState("");
  const waktuKlik = useRef(0);
  const [penuh, setPenuh] = useState(false);
  const [putar, setPutar] = useState(false);
  const [goresanAwal, setGoresanAwal] = useState(null);
  const [padKunci, setPadKunci] = useState(0);
  const [saving, setSaving] = useState(false);
  const [lainHariIni, setLainHariIni] = useState([]);
  const [tanyaTutup, setTanyaTutup] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(awalForm({ order, consent, specimens }));
    setTtd({ kosong: true, cukup: false });
    setMetode(metodeTersimpan());
    setKlikUntuk("");
    setPenuh(false);
    setPutar(false);
    setGoresanAwal(null);
    setPadKunci((n) => n + 1);
    setTanyaTutup(false);
  }, [open, consent, order, specimens]);

  // Persetujuan lain pasien ini pada kunjungan (hari) yang sama → tawarkan pakai ulang.
  useEffect(() => {
    if (!open || consent || !order?.patient_id) {
      setLainHariIni([]);
      return;
    }
    let hidup = true;
    const mulai = new Date(`${tanggalJakarta(new Date())}T00:00:00+07:00`).toISOString();
    daftarAktif(
      "Consent",
      { patient_id: order.patient_id, waktu: { $gte: mulai } },
      { sort: "-waktu", limit: 10 },
    )
      .then((rows) => {
        if (!hidup) return;
        setLainHariIni(
          rows.filter(
            (c) =>
              c.order_id !== order.id &&
              (c.status || "setuju") === "setuju" &&
              !c.sumber_consent_id,
          ),
        );
      })
      .catch(() => hidup && setLainHariIni([]));
    return () => {
      hidup = false;
    };
  }, [open, consent, order]);

  const menolak = form.status === "menolak";
  const wali = form.hubungan_dengan_pasien !== "Pasien sendiri";
  const umur = umurTahun(order?.tgl_lahir);
  const paragraf = useMemo(
    () => teksPernyataan({ kode: form.jenis_tindakan_kode, menolak, wali }),
    [form.jenis_tindakan_kode, menolak, wali],
  );
  const perluOrder = useMemo(() => new Set(tindakanOrder(specimens || [])), [specimens]);
  const poinLengkap = POIN_PENJELASAN.every((p) => form.poin.includes(p.kode));

  const kurangData = [
    !poinLengkap && "centang semua poin penjelasan",
    form.nama_penandatangan.trim().length < 3 && "nama penandatangan",
    wali && form.identitas_wali.trim().length < 4 && "identitas wali",
    wali && form.saksi.trim().length < 3 && "saksi",
    menolak && form.alasan_menolak.trim().length < 3 && "alasan penolakan",
  ].filter(Boolean);

  const pakaiKlik = metode === "klik";
  const isiPernyataan = JSON.stringify([
    paragraf,
    form.nama_penandatangan.trim(),
    form.hubungan_dengan_pasien,
  ]);
  const sudahKlik = klikUntuk === isiPernyataan;
  const sudahMenyatakan = pakaiKlik ? sudahKlik : ttd.cukup;
  const kurang = [
    ...kurangData,
    !sudahMenyatakan &&
      (pakaiKlik ? `klik "Saya ${menolak ? "MENOLAK" : "SETUJU"}"` : "tanda tangan"),
  ].filter(Boolean);
  const siapLayarTtd = kurangData.length === 0 && !sudahMenyatakan;

  function klikPernyataan() {
    // Ketukan ganda tak sengaja (stylus/jari) jangan langsung membatalkan.
    if (sudahKlik && Date.now() - waktuKlik.current < 1000) return;
    waktuKlik.current = Date.now();
    setKlikUntuk(sudahKlik ? "" : isiPernyataan);
  }

  function gantiMetode(v) {
    if (v === metode) return;
    setMetode(v);
    setTtd({ kosong: true, cukup: false });
    setGoresanAwal(null);
    setKlikUntuk("");
    try {
      localStorage.setItem(KUNCI_METODE, v);
    } catch {
      // Penyimpanan browser diblokir: pilihan berlaku untuk formulir ini saja.
    }
  }

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function togglePoin(kode) {
    setForm((f) => ({
      ...f,
      poin: f.poin.includes(kode) ? f.poin.filter((k) => k !== kode) : [...f.poin, kode],
    }));
  }

  function gantiHubungan(v) {
    const keWali = v !== "Pasien sendiri";
    setForm((f) => {
      let nama = f.nama_penandatangan;
      if (!keWali) nama = order?.nama_pasien || nama;
      // Beralih ke wali: nama pasien jangan terbawa sebagai nama penandatangan.
      else if (
        nama.trim().toUpperCase() ===
        String(order?.nama_pasien || "")
          .trim()
          .toUpperCase()
      )
        nama = "";
      return { ...f, hubungan_dengan_pasien: v, nama_penandatangan: nama };
    });
    if (keWali) setTimeout(() => document.getElementById("konsen-nama")?.focus(), 60);
  }

  // Ada isian yang hilang bila ditutup: tanda tangan sudah digores atau poin sudah dicentang.
  const adaIsian = !ttd.kosong || sudahKlik || form.poin.length > 0;
  function mintaTutup(v) {
    if (v) return onOpenChange(true);
    if (saving) return;
    if (adaIsian) setTanyaTutup(true);
    else onOpenChange(false);
  }

  /** Pindah mode 1 layar penuh TTD tanpa kehilangan goresan. */
  function ubahPenuh(v) {
    setGoresanAwal(padRef.current?.ambilGoresan() || null);
    setPenuh(v);
    if (!v) setPutar(false);
    setPadKunci((n) => n + 1);
  }

  async function kirim(payload, pesan) {
    setSaving(true);
    try {
      await simpanFn({ data: { order_id: order.id, id: consent?.id, ...payload } });
      toast.success(pesan);
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan persetujuan");
    } finally {
      setSaving(false);
    }
  }

  async function simpanForm() {
    if (kurang.length) {
      toast.error(`Lengkapi: ${kurang.join(", ")}`);
      return;
    }
    let fileUri = "";
    if (!pakaiKlik) {
      setSaving(true);
      try {
        const blob = await padRef.current.ambilBlob();
        const file = new File([blob], `ttd-${order.no_lab}.png`, { type: "image/png" });
        fileUri = (await base44.integrations.Core.UploadPrivateFile({ file })).file_uri;
      } catch (err) {
        setSaving(false);
        toast.error(err?.message || "Gagal mengunggah tanda tangan");
        return;
      }
      setSaving(false);
    }
    await kirim(
      {
        status: form.status,
        jenis_tindakan_kode: form.jenis_tindakan_kode,
        poin_dijelaskan: form.poin,
        nama_penandatangan: form.nama_penandatangan.trim(),
        hubungan_dengan_pasien: form.hubungan_dengan_pasien,
        identitas_wali: wali ? form.identitas_wali.trim() : "",
        saksi: form.saksi.trim(),
        alasan_menolak: menolak ? form.alasan_menolak.trim() : "",
        metode_persetujuan: metode,
        tanda_tangan: fileUri,
      },
      menolak ? "Penolakan tindakan tercatat" : "Persetujuan tindakan tersimpan",
    );
  }

  const labelTindakan = infoTindakan(form.jenis_tindakan_kode).label;

  const tombolKlik = (besar) => (
    <TombolKlik
      besar={besar}
      menolak={menolak}
      dipilih={sudahKlik}
      disabled={saving || (!sudahKlik && kurangData.length > 0)}
      nama={form.nama_penandatangan.trim()}
      onKlik={klikPernyataan}
    />
  );

  const klikRingkas = (
    <div className="space-y-1">
      {tombolKlik(false)}
      <p className="text-[11px] text-muted-foreground">
        {kurangData.length
          ? `Lengkapi dulu: ${kurangData.join(", ")}.`
          : "Diklik oleh pasien/wali sendiri. Nama, waktu, dan petugas tercatat sebagai bukti."}
      </p>
    </div>
  );

  const padRingkas = (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span id="ttd-label" className="text-[12px] font-semibold text-foreground">
          {menolak ? "Tanda tangan penolakan" : "Tanda tangan"}
          <span className="ml-0.5 text-red-600">*</span>
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 gap-1 border-primary/40 text-primary hover:bg-primary/5 hover:text-primary"
          onClick={() => ubahPenuh(true)}
        >
          <Maximize2 className="h-3 w-3" /> Layar TTD 1 layar penuh
        </Button>
      </div>
      <div className="relative">
        <SignaturePad
          key={padKunci}
          ref={padRef}
          labelId="ttd-label"
          height={170}
          awal={goresanAwal}
          onUbah={setTtd}
        />
        {!poinLengkap ? (
          <div className="absolute inset-0 top-6 flex items-center justify-center rounded bg-white/85 px-4 text-center text-[12px] font-semibold text-muted-foreground">
            Centang semua poin penjelasan di atas sebelum pasien menandatangani.
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      <Dialog open={open} onOpenChange={mintaTutup}>
        <DialogContent
          className={cn(
            "flex w-full flex-col gap-0 p-0",
            penuh
              ? "left-0 top-0 h-[100dvh] max-w-none translate-x-0 translate-y-0 overflow-hidden border-0 sm:rounded-none"
              : "max-h-[100dvh] overflow-hidden sm:max-h-[92dvh] sm:max-w-[640px]",
          )}
        >
          <DialogHeader
            className={cn(
              "shrink-0 border-b border-border px-4",
              penuh ? "bg-white py-2.5 pr-12" : "py-3 pr-12",
            )}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-left">
              <DialogTitle className={cn("text-[15px]", menolak && "text-red-700")}>
                {menolak ? "Penolakan tindakan" : "Persetujuan tindakan"}
              </DialogTitle>
              {penuh ? (
                <span className="text-[13px] text-muted-foreground">
                  <b className="text-foreground">{order?.nama_pasien}</b> ·{" "}
                  <span className="tnum">{order?.no_lab}</span> · {labelTindakan}
                </span>
              ) : null}
            </div>
          </DialogHeader>

          {penuh ? (
            <div className="min-h-0 flex-1 overflow-hidden bg-slate-50/70 p-2">
              <div
                className={cn("flex h-full min-h-0 w-full flex-col gap-2", putar && "rotate-180")}
              >
                {/* Penjelasan bisa digulir (disembunyikan di layar pendek, mis. HP mendatar); kalimat
                    persetujuan selalu tampak. Sisa layar untuk kotak tanda tangan. */}
                <div className="max-h-[22%] shrink-0 space-y-1.5 [@media(max-height:500px)]:hidden overflow-y-auto rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] leading-relaxed text-slate-800">
                  {paragraf.slice(0, -1).map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
                <p className="shrink-0 px-1 text-[13px] font-semibold leading-snug text-slate-950">
                  {paragraf[paragraf.length - 1]}
                </p>

                {pakaiKlik ? (
                  <>
                    <p className="shrink-0 px-1 text-[13px] text-slate-600">
                      Yang menyatakan:{" "}
                      <b className="text-slate-900">{form.nama_penandatangan || "—"}</b> (
                      {form.hubungan_dengan_pasien})
                    </p>
                    {tombolKlik(true)}
                  </>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-slate-200 bg-white p-2">
                    <div className="mb-1 flex shrink-0 flex-wrap items-baseline justify-between gap-2">
                      <span id="ttd-label" className="text-[14px] font-bold text-foreground">
                        {menolak ? "Tanda tangan penolakan" : "Tanda tangan pasien / wali"}
                        <span className="ml-0.5 text-red-600">*</span>
                      </span>
                      <span className="text-[13px] text-slate-600">
                        Penandatangan:{" "}
                        <b className="text-slate-900">{form.nama_penandatangan || "—"}</b> (
                        {form.hubungan_dengan_pasien})
                      </span>
                    </div>
                    <div className="relative flex min-h-0 flex-1 flex-col">
                      <SignaturePad
                        key={padKunci}
                        ref={padRef}
                        labelId="ttd-label"
                        fill
                        awal={goresanAwal}
                        terbalik={putar}
                        onUbah={setTtd}
                      />
                      {!poinLengkap ? (
                        <div className="absolute inset-0 top-9 flex flex-col items-center justify-center gap-2 rounded-lg bg-white/90 px-4 text-center">
                          <p className="max-w-sm text-[13px] font-semibold text-muted-foreground">
                            Centang semua poin penjelasan di formulir sebelum pasien menandatangani.
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => ubahPenuh(false)}
                          >
                            Kembali ke formulir
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              <p className="rounded border border-border bg-muted px-2 py-1.5 text-[12px] text-muted-foreground">
                Order <b className="tnum">{order?.no_lab}</b> · {order?.nama_pasien}
                {umur != null ? ` · ${umur} th` : ""}
              </p>

              {lainHariIni.length ? (
                <div className="space-y-1.5 rounded border border-sky-200 bg-sky-50 p-2.5 text-[12px] text-sky-900">
                  <p className="font-semibold">Pasien sudah memberi persetujuan hari ini</p>
                  {lainHariIni.slice(0, 3).map((c) => {
                    const cocok = persetujuanMencakup(c.jenis_tindakan_kode, specimens || []);
                    return (
                      <div key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {c.jenis_tindakan} · {formatJamMenit(c.waktu)} · {c.nama_penandatangan}{" "}
                          (order <span className="tnum">{c.no_lab}</span>)
                        </span>
                        {cocok ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 bg-white"
                            disabled={saving}
                            onClick={() =>
                              kirim(
                                { sumber_consent_id: c.id },
                                `Persetujuan ${formatJamMenit(c.waktu)} dipakai untuk order ini`,
                              )
                            }
                          >
                            <Copy className="h-3 w-3" /> Gunakan persetujuan tadi (
                            {formatJamMenit(c.waktu)})
                          </Button>
                        ) : (
                          <span className="text-[11px] text-sky-800">
                            Tindakan berbeda dari order ini — isi persetujuan baru di bawah.
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {consent ? (
                <p className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[12px] text-amber-900">
                  Tersimpan: {consent.status === "menolak" ? "penolakan" : "persetujuan"}{" "}
                  {formatTanggalWaktu(consent.waktu)} oleh {consent.nama_penandatangan}. Mengubah
                  berarti menjelaskan ulang dan meminta persetujuan ulang.
                </p>
              ) : null}

              <Field label="Jenis tindakan" required>
                <select
                  className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
                  value={form.jenis_tindakan_kode}
                  onChange={(e) => set("jenis_tindakan_kode", e.target.value)}
                >
                  {JENIS_TINDAKAN.map((j) => (
                    <option key={j.kode} value={j.kode}>
                      {j.label}
                      {perluOrder.has(j.kode) ? " — sesuai spesimen order" : ""}
                    </option>
                  ))}
                </select>
              </Field>
              {!infoTindakan(form.jenis_tindakan_kode).wajib_tertulis ? (
                <p className="-mt-1 text-[11px] text-muted-foreground">
                  Spesimen yang ditampung sendiri tidak wajib persetujuan tertulis; formulir ini
                  tetap boleh diisi bila kebijakan lab memintanya.
                </p>
              ) : null}

              <div>
                <span className="mb-1 block text-[12px] font-semibold text-foreground">
                  Poin yang sudah dijelaskan ke pasien<span className="ml-0.5 text-red-600">*</span>
                </span>
                <button
                  type="button"
                  onClick={() => set("poin", poinLengkap ? [] : POIN_PENJELASAN.map((p) => p.kode))}
                  className={cn(
                    "mb-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded border px-3 py-2 text-[13px] font-semibold",
                    poinLengkap
                      ? "border-emerald-400 bg-emerald-50 text-emerald-800"
                      : "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
                  )}
                >
                  {poinLengkap
                    ? "✓ Semua poin sudah dijelaskan"
                    : "Semua poin sudah dijelaskan (tujuan, prosedur, risiko, hak menolak)"}
                </button>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {POIN_PENJELASAN.map((p) => (
                    <label
                      key={p.kode}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded border px-2.5 py-1.5 text-[12px]",
                        form.poin.includes(p.kode)
                          ? "border-teal-500 bg-teal-50 font-semibold"
                          : "border-border",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="accent-teal-600"
                        checked={form.poin.includes(p.kode)}
                        onChange={() => togglePoin(p.kode)}
                      />
                      {p.label}
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Dijelaskan oleh <b>{user?.full_name || user?.email}</b> — nama petugas & waktu
                  tercatat otomatis.
                </p>
              </div>

              <div className="inline-flex overflow-hidden rounded border border-input">
                {[
                  { v: "setuju", l: "Pasien setuju" },
                  { v: "menolak", l: "Pasien menolak" },
                ].map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    onClick={() => set("status", o.v)}
                    className={cn(
                      "inline-flex items-center gap-1 px-3 py-1.5 text-[12px] font-semibold",
                      form.status === o.v
                        ? o.v === "menolak"
                          ? "bg-red-600 text-white"
                          : "bg-primary text-primary-foreground"
                        : "bg-white",
                    )}
                  >
                    {o.v === "menolak" ? <Ban className="h-3.5 w-3.5" /> : null}
                    {o.l}
                  </button>
                ))}
              </div>

              {menolak ? (
                <Field label="Alasan penolakan" required>
                  <Input
                    value={form.alasan_menolak}
                    maxLength={300}
                    placeholder="Contoh: takut jarum, ingin periksa di tempat lain"
                    onChange={(e) => set("alasan_menolak", e.target.value)}
                  />
                </Field>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Hubungan dengan pasien" required>
                  <select
                    className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
                    value={form.hubungan_dengan_pasien}
                    onChange={(e) => gantiHubungan(e.target.value)}
                  >
                    {HUBUNGAN.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Nama penandatangan" required>
                  <Input
                    id="konsen-nama"
                    value={form.nama_penandatangan}
                    onChange={(e) => set("nama_penandatangan", e.target.value)}
                  />
                </Field>
                {wali ? (
                  <Field label="NIK / no. KTP penandatangan" required>
                    <Input
                      value={form.identitas_wali}
                      maxLength={60}
                      inputMode="numeric"
                      onChange={(e) => set("identitas_wali", e.target.value)}
                    />
                  </Field>
                ) : null}
                <Field label="Saksi" required={wali}>
                  <Input value={form.saksi} onChange={(e) => set("saksi", e.target.value)} />
                </Field>
              </div>
              {umur != null && umur < 18 ? (
                <p className="-mt-1 text-[11px] text-amber-800">
                  Pasien berumur di bawah 18 tahun — persetujuan diberikan orang tua/wali.
                </p>
              ) : null}

              <div className="space-y-2">
                <span className="block text-[12px] font-semibold text-foreground">
                  Pernyataan yang dibaca pasien
                </span>
                <Pernyataan paragraf={paragraf} />
              </div>

              <div>
                <span className="mb-1 block text-[12px] font-semibold text-foreground">
                  Cara menyatakan {menolak ? "penolakan" : "persetujuan"}
                </span>
                <div className="grid grid-cols-2 overflow-hidden rounded border border-input">
                  {[
                    { v: "klik", l: "Klik saja", Ikon: Hand },
                    { v: "ttd", l: "Tanda tangan", Ikon: PenLine },
                  ].map(({ v, l, Ikon }) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={metode === v}
                      disabled={saving}
                      onClick={() => gantiMetode(v)}
                      className={cn(
                        "inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[13px] font-semibold",
                        metode === v ? "bg-primary text-primary-foreground" : "bg-white",
                      )}
                    >
                      <Ikon className="h-3.5 w-3.5" /> {l}
                    </button>
                  ))}
                </div>
              </div>

              {pakaiKlik ? klikRingkas : padRingkas}
            </div>
          )}

          {penuh ? (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-white px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => ubahPenuh(false)}
                >
                  <Minimize2 className="h-3.5 w-3.5" /> Kembali ke formulir
                </Button>
                <Button
                  type="button"
                  variant={putar ? "secondary" : "outline"}
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setPutar((v) => !v)}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {putar ? "Kembalikan ke petugas" : "Putar 180° ke pasien"}
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {kurang.length ? (
                  <span className="text-[11px] text-muted-foreground">
                    Belum lengkap: {kurang.join(", ")}
                  </span>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant={menolak ? "destructive" : "default"}
                  disabled={saving || kurang.length > 0}
                  onClick={simpanForm}
                  className="gap-1.5 px-4"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  {menolak ? "Simpan penolakan" : "Simpan persetujuan"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="shrink-0 space-y-2 border-t border-border bg-white px-4 py-3">
              {kurang.length ? (
                <p className="text-[11px] text-muted-foreground">
                  Belum lengkap: {kurang.join(", ")}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => mintaTutup(false)}>
                  Batal
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={siapLayarTtd ? "default" : "outline"}
                  className="gap-1.5"
                  onClick={() => ubahPenuh(true)}
                >
                  {pakaiKlik ? (
                    <Maximize2 className="h-3.5 w-3.5" />
                  ) : (
                    <PenLine className="h-3.5 w-3.5" />
                  )}
                  {pakaiKlik ? "Layar pasien" : "Layar TTD"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={menolak ? "destructive" : "default"}
                  disabled={saving || kurang.length > 0}
                  onClick={simpanForm}
                  className="gap-1.5"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {menolak ? "Simpan penolakan" : "Simpan persetujuan"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog open={tanyaTutup} onOpenChange={setTanyaTutup}>
        <AlertDialogContent className="max-w-[400px]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[15px]">Buang isian persetujuan?</AlertDialogTitle>
            <AlertDialogDescription className="text-[13px]">
              {!ttd.kosong
                ? "Tanda tangan dan centang penjelasan belum disimpan. Kalau ditutup sekarang, pasien harus menandatangani ulang."
                : sudahKlik
                  ? "Pernyataan pasien belum disimpan. Kalau ditutup sekarang, pasien harus mengklik ulang."
                  : "Centang penjelasan belum disimpan. Kalau ditutup sekarang, isian itu hilang."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-[13px]">Lanjut mengisi</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-[13px] hover:bg-red-700"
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
    </>
  );
}
