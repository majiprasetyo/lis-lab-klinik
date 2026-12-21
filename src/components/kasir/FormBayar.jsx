import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Banknote,
  Building2,
  CheckCircle2,
  Gift,
  Loader2,
  Paperclip,
  Printer,
  QrCode,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/common/Field";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  JENIS_BAYAR,
  METODE_BAYAR,
  cariQrisBaruCocok,
  labelJenis,
  labelMetode,
  nominalCepat,
  referensiValid,
} from "@/lib/kasir";
import { rupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { base44 } from "@/api/base44Client";
import { useQrisMasuk } from "@/lib/useQrisMasuk";
import { PilihQrisMasuk } from "@/components/kasir/PanelQrisMasuk";
import {
  setCetakOtomatisQris,
  useCetakOtomatisQris,
} from "@/components/kasir/PemberitahuanQris";
import { ukuranKwitansiTersimpan } from "@/components/kasir/CetakKwitansi";

/** "220.000" → 220000 (hanya angka). */
function keAngka(teks) {
  const n = Number(String(teks || "").replace(/\D/g, ""));
  return Number.isFinite(n) ? n : 0;
}

const IKON = {
  bayar_langsung: Wallet,
  dibebaskan: Gift,
  tagihan_instansi: Building2,
  tunai: Banknote,
  qris: QrCode,
  transfer: ArrowLeftRight,
};

/** "Dibebaskan / gratis" → "Dibebaskan / Gratis" (judul tombol). */
const judulKapital = (t) =>
  String(t).replace(/(^|[\s/])([a-z])/g, (m, a, b) => a + b.toUpperCase());

/** Pilihan berupa ubin berikon; `tegak` = ikon di atas label. */
function Pilihan({ opsi, nilai, onPilih, label, tegak = false }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-2">
      {opsi.map((o) => {
        const Ikon = IKON[o.value];
        const aktif = nilai === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={aktif}
            onClick={() => onPilih(o.value)}
            className={cn(
              "relative flex items-center justify-center gap-2 rounded-lg border px-2 text-[13px] font-semibold transition-colors",
              tegak ? "min-h-[68px] flex-col py-2" : "h-11",
              aktif
                ? "border-primary bg-sky-50 text-primary ring-1 ring-primary"
                : "border-border bg-white text-foreground hover:bg-muted"
            )}
          >
            {Ikon ? <Ikon className={tegak ? "h-6 w-6" : "h-5 w-5"} /> : null}
            <span className="leading-tight">{judulKapital(o.label)}</span>
            {aktif ? (
              <CheckCircle2 className="absolute right-1.5 top-1.5 h-4 w-4 fill-primary text-white" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Form pembayaran satu tagihan order. */
export function FormBayar({ data, busy, onSimpan, kasirNama = "" }) {
  const [jenis, setJenis] = useState("bayar_langsung");
  const [metode, setMetode] = useState("tunai");
  const [diterimaTeks, setDiterimaTeks] = useState("");
  const [referensi, setReferensi] = useState("");
  const [bukti, setBukti] = useState(null);
  const [unggah, setUnggah] = useState(false);
  const [alasanId, setAlasanId] = useState("");
  const [keterangan, setKeterangan] = useState("");
  const [pemberi, setPemberi] = useState("");
  const [instansiId, setInstansiId] = useState("");
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [ukuranKwitansi, setUkuranKwitansi] = useState("a5");
  const uangRef = useRef(null);
  const terlihatQrisRef = useRef(null);
  const otomatisDipicuRef = useRef(false);
  const buktiRef = useRef(bukti);
  buktiRef.current = bukti;
  const onSimpanRef = useRef(onSimpan);
  onSimpanRef.current = onSimpan;

  const total = Number(data.total) || 0;
  const langsung = jenis === "bayar_langsung";
  const tunai = langsung && metode === "tunai";
  const modeQris = langsung && metode === "qris";
  const diterima = keAngka(diterimaTeks);
  const selisih = diterima - total;
  const cepat = useMemo(() => nominalCepat(total), [total]);
  const instansiPilih = (data.instansi || []).find((i) => i.id === instansiId) || null;
  const cetakOtomatis = useCetakOtomatisQris();
  const { items: qrisItems, pembaca: qrisPembaca, siap: qrisSiap } = useQrisMasuk(modeQris);

  useEffect(() => {
    setUkuranKwitansi(ukuranKwitansiTersimpan());
  }, []);

  // Begitu notifikasi QRIS baru masuk dengan nominal sama persis, otomatis simpan & cetak kuitansi.
  useEffect(() => {
    if (!modeQris || !cetakOtomatis || total <= 0) {
      terlihatQrisRef.current = null;
      otomatisDipicuRef.current = false;
      return;
    }
    if (!qrisSiap) return;
    // Saat metode QRIS baru dipilih, catat transaksi yang sudah ada agar tidak ikut terpakai otomatis.
    if (!terlihatQrisRef.current) {
      terlihatQrisRef.current = new Set(qrisItems.map((q) => q.id));
      return;
    }
    const cocok = cariQrisBaruCocok(qrisItems, terlihatQrisRef.current, total);
    for (const q of qrisItems) {
      if (q?.id) terlihatQrisRef.current.add(q.id);
    }
    if (!cocok || otomatisDipicuRef.current || busy || unggah || konfirmasi || referensi.trim()) {
      return;
    }
    otomatisDipicuRef.current = true;
    setReferensi(cocok.rrn);
    const buktiAktif = buktiRef.current;
    Promise.resolve(
      onSimpanRef.current(
        {
          jenis_bayar: "bayar_langsung",
          metode: "qris",
          jumlah_diterima: total,
          no_referensi: cocok.rrn,
          bukti_bayar: buktiAktif?.file_uri || "",
          bukti_bayar_nama: buktiAktif?.nama || "",
          alasan_pembebasan_id: "",
          keterangan_bebas: "",
          pemberi_persetujuan: "",
          instansi_id: "",
        },
        { cetakOtomatis: true, sumber: "qris_otomatis" }
      )
    )
      .then((ok) => {
        if (ok === false) {
          otomatisDipicuRef.current = false;
          setReferensi("");
        }
      })
      .catch(() => {
        otomatisDipicuRef.current = false;
        setReferensi("");
      });
  }, [modeQris, cetakOtomatis, total, qrisSiap, qrisItems, busy, unggah, konfirmasi, referensi]);

  /** Alasan tombol simpan belum aktif (kosong = siap). */
  const kurang = useMemo(() => {
    if (langsung) {
      if (tunai) return diterima < total ? `Kurang Rp ${rupiah(total - diterima)}` : "";
      if (!referensiValid(referensi))
        return metode === "qris"
          ? "Isi nomor referensi (RRN) QRIS"
          : "Isi nomor referensi transfer";
      if (metode === "transfer" && !bukti) return "Unggah bukti transfer";
      return "";
    }
    if (jenis === "dibebaskan") {
      if (!alasanId) return "Pilih alasan pembebasan";
      if (keterangan.trim().length < 3) return "Isi dasar pembebasan";
      if (!pemberi.trim()) return "Isi pemberi persetujuan";
      return "";
    }
    if (jenis === "tagihan_instansi" && !instansiId) return "Pilih instansi";
    return "";
  }, [
    langsung,
    tunai,
    diterima,
    total,
    referensi,
    metode,
    bukti,
    jenis,
    alasanId,
    keterangan,
    pemberi,
    instansiId,
  ]);

  async function pilihBukti(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUnggah(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      setBukti({ file_uri, nama: file.name });
      toast.success("Bukti pembayaran diunggah (tersimpan privat).");
    } catch (err) {
      toast.error(err?.message || "Gagal mengunggah bukti pembayaran.");
    } finally {
      setUnggah(false);
      e.target.value = "";
    }
  }

  function ubahUang(teks) {
    const n = keAngka(teks);
    setDiterimaTeks(n ? n.toLocaleString("id-ID") : "");
  }

  function minta(e) {
    e?.preventDefault?.();
    if (busy || unggah) return;
    if (kurang) {
      toast.error(kurang);
      if (tunai) uangRef.current?.focus();
      return;
    }
    setKonfirmasi(true);
  }

  function simpan() {
    setKonfirmasi(false);
    onSimpan({
      jenis_bayar: jenis,
      metode: langsung ? metode : undefined,
      jumlah_diterima: tunai ? diterima : total,
      no_referensi: langsung && metode !== "tunai" ? referensi.trim() : "",
      bukti_bayar: bukti?.file_uri || "",
      bukti_bayar_nama: bukti?.nama || "",
      alasan_pembebasan_id: jenis === "dibebaskan" ? alasanId : "",
      keterangan_bebas: jenis === "dibebaskan" ? keterangan.trim() : "",
      pemberi_persetujuan: jenis === "dibebaskan" ? pemberi.trim() : "",
      instansi_id: jenis === "tagihan_instansi" ? instansiId : "",
    });
  }

  const ringkasMetode = langsung ? labelMetode(metode) : labelJenis(jenis);

  return (
    <form className="space-y-4" onSubmit={minta}>
      <div className="relative flex items-center gap-4 overflow-hidden rounded-xl bg-gradient-to-r from-[#0b4f8a] via-[#0f6cbd] to-[#1d8fe0] px-5 py-4 text-white">
        <Wallet className="h-10 w-10 shrink-0 text-white/90" strokeWidth={1.6} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold uppercase tracking-wide text-white/90">
            Total Tagihan
          </p>
          <p className="tnum text-[34px] font-bold leading-tight">Rp {rupiah(total)}</p>
        </div>
        {kasirNama ? (
          <p className="relative text-right text-[11px] text-white/80">
            Kasir bertugas
            <span className="block font-semibold text-white">{kasirNama}</span>
          </p>
        ) : null}
      </div>

      <div>
        <p className="mb-1.5 text-[14px] font-bold text-foreground">
          Jenis Pembayaran<span className="ml-0.5 text-red-600">*</span>
        </p>
        <Pilihan
          opsi={JENIS_BAYAR}
          nilai={jenis}
          onPilih={setJenis}
          label="Jenis pembayaran"
          tegak
        />
      </div>

      {langsung ? (
        <div>
          <p className="mb-1.5 text-[14px] font-bold text-foreground">
            Metode Pembayaran<span className="ml-0.5 text-red-600">*</span>
          </p>
          <Pilihan opsi={METODE_BAYAR} nilai={metode} onPilih={setMetode} label="Metode" />
        </div>
      ) : null}

      {tunai ? (
        <div className="space-y-2">
          <label className="block">
            <span className="mb-1.5 block text-[14px] font-bold text-foreground">
              Uang Diterima (Rp)<span className="ml-0.5 text-red-600">*</span>
            </span>
            <span className="flex h-12 items-center rounded-lg border border-input bg-white focus-within:ring-2 focus-within:ring-primary/40">
              <Banknote className="ml-3 h-5 w-5 shrink-0 text-muted-foreground" />
              <input
                ref={uangRef}
                autoFocus
                inputMode="numeric"
                className="tnum h-full min-w-0 flex-1 bg-transparent px-3 text-[20px] font-semibold text-foreground placeholder:text-slate-400 focus:outline-none"
                value={diterimaTeks}
                onChange={(e) => ubahUang(e.target.value)}
                placeholder="0"
                aria-describedby="status-uang"
              />
            </span>
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {cepat.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  ubahUang(String(n));
                  uangRef.current?.focus();
                }}
                className={cn(
                  "tnum h-10 rounded-lg border text-[13px] font-semibold transition-colors",
                  diterima === n
                    ? "border-primary bg-primary text-white"
                    : "border-border bg-white hover:bg-muted"
                )}
              >
                {n === total ? "Uang Pas" : `Rp ${rupiah(n)}`}
              </button>
            ))}
          </div>
          <div
            id="status-uang"
            aria-live="polite"
            className={cn(
              "flex items-center gap-3 rounded-xl px-4 py-3",
              !diterima
                ? "bg-muted/60 text-muted-foreground"
                : selisih < 0
                  ? "bg-red-50 text-red-700"
                  : "bg-emerald-50 text-emerald-800"
            )}
          >
            {!diterima ? (
              <p className="text-[13px]">Masukkan uang diterima atau pilih nominal cepat.</p>
            ) : (
              <>
                <Wallet className="h-7 w-7 shrink-0" />
                <span className="flex-1 text-[16px] font-bold">
                  {selisih < 0 ? "Kurang" : "Kembalian"}
                </span>
                <span className="tnum text-[26px] font-bold">Rp {rupiah(Math.abs(selisih))}</span>
              </>
            )}
          </div>
        </div>
      ) : null}

      {langsung && !tunai ? (
        <div className="space-y-2">
          <p className="rounded border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[12px] text-sky-900">
            Nominal {labelMetode(metode)} otomatis sama dengan tagihan: Rp {rupiah(total)}.
          </p>
          {metode === "qris" ? (
            <div
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[12px]",
                cetakOtomatis
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-border bg-muted/40 text-muted-foreground"
              )}
            >
              <span className="flex items-center gap-2">
                {cetakOtomatis && qrisPembaca?.aktif ? (
                  <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-600" />
                ) : (
                  <Printer className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  {cetakOtomatis
                    ? qrisPembaca?.aktif
                      ? `Menunggu QRIS Rp ${rupiah(total)} masuk — otomatis simpan & cetak kuitansi (${
                          ukuranKwitansi === "thermal" ? "Struk 80mm" : "A5"
                        }).`
                      : `Cetak kuitansi otomatis aktif setelah pembayaran QRIS disimpan (${
                          ukuranKwitansi === "thermal" ? "Struk 80mm" : "A5"
                        }).`
                    : "Cetak kuitansi otomatis saat QRIS masuk nonaktif."}
                </span>
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-foreground">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-emerald-600"
                  checked={cetakOtomatis}
                  onChange={(e) => setCetakOtomatisQris(e.target.checked)}
                />
                Cetak otomatis
              </label>
            </div>
          ) : null}
          <Field
            label={metode === "qris" ? "No. referensi (RRN) QRIS" : "No. referensi transfer"}
            required
            hint={
              metode === "qris"
                ? "12 digit RRN pada struk EDC / notifikasi QRIS — dipakai untuk rekonsiliasi setoran."
                : "Nomor referensi pada bukti transfer (minimal 6 huruf/angka)."
            }
          >
            <Input autoFocus value={referensi} onChange={(e) => setReferensi(e.target.value)} />
          </Field>
          {metode === "qris" ? (
            <PilihQrisMasuk total={total} nilai={referensi} onPilih={setReferensi} />
          ) : null}
        </div>
      ) : null}

      {jenis === "dibebaskan" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Alasan pembebasan" required>
            <Select value={alasanId} onChange={(e) => setAlasanId(e.target.value)}>
              <option value="">— pilih alasan —</option>
              {(data.alasan || []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nama}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Disetujui oleh" required hint="Nama pejabat yang menyetujui">
            <Input value={pemberi} onChange={(e) => setPemberi(e.target.value)} />
          </Field>
          <Field
            label="Dasar pembebasan"
            required
            hint="Mis. nomor SK, surat keterangan tidak mampu, atau memo pimpinan — untuk audit Rekap & Setoran"
            className="sm:col-span-2"
          >
            <QuickTextTextarea
              kunci="kasir.keterangan_bebas"
              rows={2}
              value={keterangan}
              onChange={setKeterangan}
            />
          </Field>
        </div>
      ) : null}

      {jenis === "tagihan_instansi" ? (
        <Field label="Instansi penjamin" required>
          <Select value={instansiId} onChange={(e) => setInstansiId(e.target.value)}>
            <option value="">— pilih instansi —</option>
            {(data.instansi || []).map((i) => (
              <option key={i.id} value={i.id}>
                {i.nama}
                {i.no_pks ? ` · PKS ${i.no_pks}` : ""}
              </option>
            ))}
          </Select>
          {instansiPilih ? (
            <span className="mt-1 block text-[11px] text-muted-foreground">
              No. PKS: {instansiPilih.no_pks || "belum diisi di Pengaturan Kasir"}
            </span>
          ) : null}
        </Field>
      ) : null}

      {langsung && !tunai ? (
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-input bg-white px-2 py-1.5 text-[12px] font-semibold">
            {unggah ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Paperclip className="h-3.5 w-3.5" />
            )}
            {bukti
              ? "Ganti bukti bayar"
              : metode === "transfer"
                ? "Unggah bukti transfer (wajib)"
                : "Unggah bukti bayar (opsional)"}
            <input
              type="file"
              className="hidden"
              accept="image/*,application/pdf"
              onChange={pilihBukti}
            />
          </label>
          {bukti ? (
            <span className="truncate text-[11px] text-muted-foreground">{bukti.nama}</span>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3">
        {kurang ? <span className="text-[12px] font-medium text-red-700">{kurang}</span> : null}
        <Button
          type="submit"
          className="h-12 min-w-[240px] gap-2 text-[15px] font-bold"
          disabled={busy || unggah || !!kurang}
          title="Enter = simpan"
        >
          {busy ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <CheckCircle2 className="h-5 w-5" />
          )}
          Simpan Pembayaran
        </Button>
      </div>

      <Dialog open={konfirmasi} onOpenChange={setKonfirmasi}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Simpan pembayaran?</DialogTitle>
            <DialogDescription>Periksa sekali lagi sebelum disimpan.</DialogDescription>
          </DialogHeader>
          <dl className="tnum grid grid-cols-2 gap-y-1 text-[13px]">
            <dt className="text-muted-foreground">Total</dt>
            <dd className="text-right font-bold">Rp {rupiah(total)}</dd>
            <dt className="text-muted-foreground">Metode</dt>
            <dd className="text-right">{ringkasMetode}</dd>
            {tunai ? (
              <>
                <dt className="text-muted-foreground">Uang diterima</dt>
                <dd className="text-right">Rp {rupiah(diterima)}</dd>
                <dt className="text-muted-foreground">Kembalian</dt>
                <dd className="text-right text-[16px] font-bold text-emerald-700">
                  Rp {rupiah(Math.max(0, selisih))}
                </dd>
              </>
            ) : null}
            {jenis === "tagihan_instansi" && instansiPilih ? (
              <>
                <dt className="text-muted-foreground">Instansi</dt>
                <dd className="text-right">{instansiPilih.nama}</dd>
              </>
            ) : null}
          </dl>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setKonfirmasi(false)}>
              Periksa lagi
            </Button>
            <Button type="button" autoFocus onClick={simpan} disabled={busy}>
              Ya, simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
