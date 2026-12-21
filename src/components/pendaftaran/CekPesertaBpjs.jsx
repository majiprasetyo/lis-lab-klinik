import { useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, Loader2, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import { KartuStatusPeserta } from "@/components/pcare/KartuStatusPeserta";
import { TabelBandingPcare } from "@/components/pcare/TabelBandingPcare";
import { PCARE_FIELDS } from "@/lib/pcare";
import { cekPesertaPcareFn } from "@/lib/server-fns";

/**
 * Nomor kartu BPJS + tombol "Cek Peserta" dan hasilnya.
 * Informasi saja — status tidak aktif tidak menghalangi penyimpanan order.
 */
export function CekPesertaBpjs({ form, set, patient, pcare, setPcare, onTerapkan, boleh }) {
  const cek = useServerFn(cekPesertaPcareFn);
  const noKartu = String(form.no_kartu_bpjs || "");
  const memuat = !!pcare?.memuat;
  const hasil = pcare?.hasil || null;
  const status = pcare?.status || "belum_dicek";
  const autoRef = useRef("");

  // Lengkapi otomatis field pasien yang masih kosong (sekali per pasien + kartu).
  useEffect(() => {
    if (!patient?.id || !hasil) return;
    const kunci = `${patient.id}:${hasil.no_kartu || noKartu}`;
    if (autoRef.current === kunci) return;
    const kosong = {};
    PCARE_FIELDS.forEach(({ kunci: field }) => {
      const nilaiPcare = hasil[field];
      if (nilaiPcare && !String(patient[field] || "").trim()) kosong[field] = nilaiPcare;
    });
    if (!Object.keys(kosong).length) return;
    autoRef.current = kunci;
    onTerapkan(kosong, true);
  }, [patient, hasil, noKartu, onTerapkan]);

  async function jalankan(paksa) {
    if (!boleh || noKartu.length !== 13) return;
    setPcare((p) => ({ ...p, memuat: true, pesan: "" }));
    try {
      const res = await cek({ data: { no_kartu: noKartu, paksa: !!paksa } });
      const isi = res?.ok ? res.data : null;
      setPcare({
        memuat: false,
        status: res?.ok ? (isi?.aktif ? "aktif" : "tidak_aktif") : "gagal",
        waktu: res?.ok ? res.waktu || new Date().toISOString() : "",
        faskes: isi?.faskes_terdaftar || "",
        hasil: isi,
        pesan: res?.ok ? "" : res?.message || "Peserta tidak ditemukan.",
        dari_cache: !!res?.dari_cache,
      });
    } catch (err) {
      setPcare({
        memuat: false,
        status: "gagal",
        waktu: "",
        faskes: "",
        hasil: null,
        pesan: err?.message || "Gagal menghubungi PCare.",
        dari_cache: false,
      });
    }
  }

  return (
    <div className="space-y-2">
      <Field
        label="Nomor kartu BPJS"
        required
        hint="13 digit sesuai kartu BPJS / KIS peserta"
      >
        <div className="flex gap-2">
          <Input
            className="flex-1"
            value={noKartu}
            inputMode="numeric"
            maxLength={13}
            placeholder="13 digit no. kartu BPJS"
            onChange={(e) => set("no_kartu_bpjs", e.target.value.replace(/[^\d]/g, ""))}
          />
          {boleh ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 shrink-0 gap-1.5 text-[12px]"
              disabled={noKartu.length !== 13 || memuat}
              onClick={() => jalankan(false)}
            >
              {memuat ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              Cek Peserta
            </Button>
          ) : null}
        </div>
      </Field>

      <KartuStatusPeserta status={status} hasil={hasil} dariCache={pcare?.dari_cache} />

      {status === "gagal" ? (
        <div className="rounded border border-border bg-muted px-2.5 py-2 text-[12px] text-foreground">
          <div className="flex items-start justify-between gap-2">
            <p className="flex items-start gap-1.5">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              {pcare?.pesan || "Peserta tidak ditemukan / PCare tidak merespons."}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 shrink-0 gap-1 text-[11px]"
              disabled={memuat || noKartu.length !== 13}
              onClick={() => jalankan(true)}
            >
              {memuat ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              Coba lagi
            </Button>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Order tetap dapat disimpan meski peserta belum terverifikasi.
          </p>
        </div>
      ) : null}

      {hasil && status !== "gagal" ? (
        patient ? (
          <TabelBandingPcare patient={patient} hasil={hasil} onTerapkan={onTerapkan} />
        ) : (
          <p className="text-[11px] text-muted-foreground">
            Pilih atau daftarkan pasien untuk melengkapi nama, tanggal lahir, jenis kelamin, dan NIK
            dari PCare.
          </p>
        )
      ) : null}
    </div>
  );
}