import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/common/Field";
import { formatTanggal } from "@/lib/format";
import { KartuPasienLama } from "@/components/pendaftaran/KartuPasienLama";
import { KartuStatusPeserta } from "@/components/pcare/KartuStatusPeserta";
import { TabelBandingPcare } from "@/components/pcare/TabelBandingPcare";
import {
  cariPasienKunciFn,
  cekPesertaNikFn,
  cekPesertaPcareFn,
  kunjunganPasienFn,
} from "@/lib/server-fns";

const PESAN_PANJANG = "Masukkan 16 digit NIK atau 13 digit No. Kartu BPJS.";

/**
 * Cari pasien dengan NIK (16 digit) atau No. Kartu BPJS (13 digit).
 * Urutan: database LIS lebih dulu, lalu PCare bila penjamin BPJS atau tidak ditemukan di LIS.
 */
export function CariPasienKunci({
  penjamin,
  patient,
  bolehCek,
  onPilihPasien,
  onPasienBaru,
  onPcare,
  onTerapkan,
  onSaranBpjs,
  onFokus,
}) {
  const cariKunci = useServerFn(cariPasienKunciFn);
  const cekNik = useServerFn(cekPesertaNikFn);
  const cekKartu = useServerFn(cekPesertaPcareFn);
  const muatKunjungan = useServerFn(kunjunganPasienFn);

  const [kunci, setKunci] = useState("");
  const [memuat, setMemuat] = useState(false);
  const [pesan, setPesan] = useState("");
  const [daftar, setDaftar] = useState([]);
  const [kunjungan, setKunjungan] = useState([]);
  const [dariCari, setDariCari] = useState(false);
  const [pcare, setPcare] = useState(null);
  const [baru, setBaru] = useState(false);

  async function pilih(p) {
    setDaftar([]);
    setBaru(false);
    setDariCari(true);
    onPilihPasien?.(p);
    onFokus?.("sumber");
    try {
      const rows = await muatKunjungan({ data: { patient_id: p.id } });
      setKunjungan(rows || []);
    } catch {
      setKunjungan([]);
    }
  }

  async function jalankan(e) {
    e?.preventDefault();
    const angka = kunci.replace(/\D/g, "");
    setPesan("");
    setPcare(null);
    setBaru(false);
    setKunjungan([]);
    setDariCari(false);

    if (angka.length !== 16 && angka.length !== 13) {
      setDaftar([]);
      setPesan(PESAN_PANJANG);
      return;
    }

    setMemuat(true);
    try {
      const res = await cariKunci({ data: { kunci: angka } });
      const ketemu = res?.pasien || [];
      setDaftar(ketemu);

      if (ketemu.length === 1) await pilih(ketemu[0]);

      // PCare: penjamin BPJS, atau pasien tidak ditemukan di data LIS.
      if (penjamin !== "bpjs" && ketemu.length) return;

      if (!bolehCek) {
        if (!ketemu.length) {
          setBaru(true);
          onPasienBaru?.({
            nik: angka.length === 16 ? angka : "",
            no_kartu_bpjs: angka.length === 13 ? angka : "",
          });
          onFokus?.("nama");
        }
        return;
      }

      const hasil =
        angka.length === 16
          ? await cekNik({ data: { nik: angka } })
          : await cekKartu({ data: { no_kartu: angka } });
      setPcare(hasil || null);

      if (hasil?.ok) {
        onPcare?.(hasil);
        if (!ketemu.length) {
          onPasienBaru?.({
            nama: hasil.data?.nama || "",
            tgl_lahir: hasil.data?.tgl_lahir || "",
            jenis_kelamin: hasil.data?.jenis_kelamin || "",
            nik: angka.length === 16 ? angka : hasil.data?.nik || "",
            no_kartu_bpjs: hasil.data?.no_kartu || (angka.length === 13 ? angka : ""),
            no_hp: hasil.data?.no_hp || "",
          });
          onFokus?.("nama");
        }
      } else if (!ketemu.length) {
        setBaru(true);
        onPasienBaru?.({
          nik: angka.length === 16 ? angka : "",
          no_kartu_bpjs: angka.length === 13 ? angka : "",
        });
        onFokus?.("nama");
      }
    } catch (err) {
      setPesan(err?.message || "Pencarian gagal.");
    } finally {
      setMemuat(false);
    }
  }

  const isi = pcare?.ok ? pcare.data : null;
  const statusPcare = pcare ? (pcare.ok ? (isi?.aktif ? "aktif" : "tidak_aktif") : "gagal") : "";
  const tampilKartu = penjamin !== "bpjs";

  return (
    <div className="space-y-2">
      <form onSubmit={jalankan} className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="mb-1 block text-[12px] font-semibold text-foreground">
            NIK / No. Kartu BPJS
          </span>
          <span className="relative block">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="tnum pl-7"
              value={kunci}
              inputMode="numeric"
              autoComplete="off"
              placeholder="16 digit NIK atau 13 digit No. Kartu BPJS"
              onChange={(e) => setKunci(e.target.value.replace(/\D/g, "").slice(0, 16))}
            />
          </span>
        </label>
        <Button
          type="submit"
          size="sm"
          className="h-9 shrink-0 gap-1.5 text-[12px]"
          disabled={memuat}
        >
          {memuat ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Search className="h-3.5 w-3.5" />
          )}
          Cari
        </Button>
      </form>

      {pesan ? (
        <p className="flex items-start gap-1.5 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[12px] text-amber-900">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {pesan}
        </p>
      ) : null}

      {daftar.length > 1 ? (
        <div className="rounded border border-border">
          <p className="border-b border-border bg-muted/60 px-2 py-1 text-[11px] font-semibold">
            {daftar.length} pasien cocok — pilih satu
          </p>
          <ul className="divide-y divide-border">
            {daftar.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => pilih(p)}
                  className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left hover:bg-accent"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold">{p.nama}</span>
                    <span className="tnum block text-[11px] text-muted-foreground">
                      {p.no_rm || "tanpa RM"} · {formatTanggal(p.tgl_lahir)} · {p.jenis_kelamin}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold text-primary">Pilih</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {baru ? (
        <div className="rounded border border-dashed border-border bg-muted/60 px-2.5 py-2">
          <p className="text-[12px] font-semibold text-foreground">
            Pasien baru — isi data manual
          </p>
          <p className="text-[11px] text-muted-foreground">
            NIK/kartu tidak ditemukan di data LIS
            {pcare && !pcare.ok ? ` maupun PCare (${pcare.message || "tidak ditemukan"})` : ""}.
            Lengkapi nama, tanggal lahir, alamat, dan no. HP.
          </p>
        </div>
      ) : null}

      {pcare && !pcare.ok && !baru ? (
        <p className="rounded border border-border bg-muted/60 px-2 py-1.5 text-[11px] text-muted-foreground">
          PCare: {pcare.message || "peserta tidak ditemukan"} — data LIS tetap dipakai.
        </p>
      ) : null}

      {patient && dariCari ? (
        <KartuPasienLama patient={patient} kunjungan={kunjungan} />
      ) : null}

      {isi && tampilKartu ? (
        <KartuStatusPeserta status={statusPcare} hasil={isi} dariCache={pcare?.dari_cache} />
      ) : null}

      {isi && patient && tampilKartu ? (
        <TabelBandingPcare patient={patient} hasil={isi} onTerapkan={onTerapkan} />
      ) : null}

      {isi?.aktif && penjamin === "umum" ? (
        <div className="flex items-center justify-between gap-2 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[12px] text-emerald-900">
          <span>Peserta BPJS aktif — ganti penjamin ke BPJS?</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 shrink-0 text-[11px]"
            onClick={onSaranBpjs}
          >
            Pakai BPJS
          </Button>
        </div>
      ) : null}
    </div>
  );
}