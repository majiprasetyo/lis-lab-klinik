import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, Loader2, Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/common/Field";
import { formatTanggal } from "@/lib/format";
import { samarkanNomor } from "@/lib/nik-samar";
import { KartuPasienLama } from "@/components/pendaftaran/KartuPasienLama";
import { KartuStatusPeserta } from "@/components/pcare/KartuStatusPeserta";
import { TabelBandingPcare } from "@/components/pcare/TabelBandingPcare";
import {
  cariPasienFn,
  cariPasienKunciFn,
  cekPesertaNikFn,
  cekPesertaPcareFn,
  kunjunganPasienFn,
} from "@/lib/server-fns";

const PESAN_TIDAK_ADA =
  "Tidak ada pasien yang cocok. Ketik 16 digit NIK atau 13 digit No. Kartu BPJS untuk cek data BPJS, atau daftarkan sebagai pasien baru.";

/** Teks berisi angka saja (spasi/titik/strip diabaikan) → deret angkanya; selain itu "". */
function angkaSaja(teks) {
  const t = String(teks || "").trim();
  return /^[\d\s.-]+$/.test(t) ? t.replace(/\D/g, "") : "";
}

/**
 * Satu kotak pencarian pasien:
 * - 16 digit (NIK) / 13 digit (No. Kartu BPJS) → cari pasti di LIS, lalu PCare bila perlu;
 * - nama / no. RM / sebagian NIK → saran langsung dari database pasien LIS saat mengetik.
 */
export function CariPasienKunci({
  penjamin,
  patient,
  patients = [],
  memuatPasien,
  onClear,
  onNew,
  bolehCek,
  onPilihPasien,
  onPasienBaru,
  onPcare,
  onTerapkan,
  onSaranBpjs,
  onFokus,
  onUlangi,
  onKunjungan,
}) {
  const cariPasien = useServerFn(cariPasienFn);
  const cariKunci = useServerFn(cariPasienKunciFn);
  const cekNik = useServerFn(cekPesertaNikFn);
  const cekKartu = useServerFn(cekPesertaPcareFn);
  const muatKunjungan = useServerFn(kunjunganPasienFn);

  const [kunci, setKunci] = useState("");
  const [fokusDaftar, setFokusDaftar] = useState(0);
  const [memuat, setMemuat] = useState(false);
  const [sedangCari, setSedangCari] = useState(false);
  const [saranServer, setSaranServer] = useState({ q: "", items: [] });
  const [pesan, setPesan] = useState("");
  const [daftar, setDaftar] = useState([]);
  const [kunjungan, setKunjungan] = useState([]);
  const [pcare, setPcare] = useState(null);
  const [baru, setBaru] = useState(false);
  /** Pasien LIS dengan NIK / no. kartu yang sedang diketik (dicek otomatis). */
  const [terdaftar, setTerdaftar] = useState({ kunci: "", pasien: [] });

  async function pilih(p) {
    setDaftar([]);
    setBaru(false);
    setKunci("");
    onPilihPasien?.(p);
    onFokus?.("sumber");
  }

  // Riwayat kunjungan pasien terpilih (dari kotak cari maupun dari tempat lain).
  useEffect(() => {
    let hidup = true;
    setKunjungan([]);
    onKunjungan?.([]);
    if (!patient?.id) return undefined;
    muatKunjungan({ data: { patient_id: patient.id } })
      .then((rows) => {
        if (!hidup) return;
        setKunjungan(rows || []);
        onKunjungan?.(rows || []);
      })
      .catch(() => hidup && setKunjungan([]));
    return () => {
      hidup = false;
    };
    // onKunjungan sengaja tidak jadi dependensi (callback dari induk berubah tiap render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient?.id, muatKunjungan]);

  const angkaKetik = angkaSaja(kunci);
  const nomorKunci = angkaKetik.length === 16 || angkaKetik.length === 13;
  const kataCari = kunci.trim();

  // Cari langsung ke database untuk nama / no. RM / sebagian NIK (tidak terpotong batas 500 pasien).
  useEffect(() => {
    if (patient || kataCari.length < 2 || nomorKunci) {
      setSedangCari(false);
      return undefined;
    }
    let hidup = true;
    setSedangCari(true);
    const t = setTimeout(() => {
      cariPasien({ data: { q: kataCari, limit: 8 } })
        .then((res) => {
          if (!hidup) return;
          setSaranServer({ q: kataCari, items: res?.items || [] });
        })
        .catch(() => {
          if (!hidup) return;
          setSaranServer({ q: kataCari, items: [] });
        })
        .finally(() => {
          if (hidup) setSedangCari(false);
        });
    }, 200);
    return () => {
      hidup = false;
      clearTimeout(t);
    };
  }, [patient, kataCari, nomorKunci, cariPasien]);

  /** Saran langsung dari pasien LIS (hasil server digabung daftar lokal jika tersedia). */
  const saran = useMemo(() => {
    const kata = kataCari.toLowerCase();
    if (kata.length < 2 || nomorKunci) return [];
    const angkaKata = angkaSaja(kata);
    const sudah = new Set();
    const hasil = [];
    const dariServer = saranServer.q === kataCari ? saranServer.items : [];
    for (const p of dariServer) {
      if (p?.id && !sudah.has(p.id)) {
        sudah.add(p.id);
        hasil.push(p);
      }
    }
    for (const p of patients) {
      if (hasil.length >= 8) break;
      if (!p?.id || sudah.has(p.id)) continue;
      const cocok = [p.nama, p.no_rm, p.nik, p.no_kartu_bpjs].some((v) => {
        const isi = String(v || "").toLowerCase();
        return isi.includes(kata) || (angkaKata.length >= 4 && isi.includes(angkaKata));
      });
      if (cocok) {
        sudah.add(p.id);
        hasil.push(p);
      }
    }
    return hasil.slice(0, 8);
  }, [patients, saranServer, kataCari, nomorKunci]);

  useEffect(() => setFokusDaftar(0), [kunci]);

  // NIK 16 digit / kartu 13 digit lengkap: langsung cek apakah sudah terdaftar di LIS.
  useEffect(() => {
    if (patient || !nomorKunci) return undefined;
    let hidup = true;
    const t = setTimeout(() => {
      cariKunci({ data: { kunci: angkaKetik } })
        .then((res) => hidup && setTerdaftar({ kunci: angkaKetik, pasien: res?.pasien || [] }))
        .catch(() => hidup && setTerdaftar({ kunci: "", pasien: [] }));
    }, 250);
    return () => {
      hidup = false;
      clearTimeout(t);
    };
  }, [patient, nomorKunci, angkaKetik, cariKunci]);

  const sudahTerdaftar = nomorKunci && terdaftar.kunci === angkaKetik ? terdaftar.pasien : [];
  const jenisNomor = angkaKetik.length === 16 ? "NIK" : "No. Kartu BPJS";

  async function jalankan(e) {
    e?.preventDefault();
    const angka = angkaKetik;
    setPesan("");

    // Bukan NIK/kartu lengkap: pakai saran pasien LIS (jika masih mencari, jemput dari server dulu).
    if (!nomorKunci) {
      if (saran.length) {
        await pilih(saran[Math.min(fokusDaftar, saran.length - 1)]);
        return;
      }
      if (kataCari.length >= 2) {
        setMemuat(true);
        try {
          const res = await cariPasien({ data: { q: kataCari, limit: 8 } });
          const ketemu = res?.items || [];
          setSaranServer({ q: kataCari, items: ketemu });
          if (ketemu.length === 1) await pilih(ketemu[0]);
          else if (!ketemu.length) setPesan(PESAN_TIDAK_ADA);
        } catch {
          setPesan(PESAN_TIDAK_ADA);
        } finally {
          setMemuat(false);
        }
      } else if (kataCari) {
        setPesan(PESAN_TIDAK_ADA);
      }
      return;
    }

    setPcare(null);
    setBaru(false);

    setMemuat(true);
    try {
      const res = await cariKunci({ data: { kunci: angka } });
      const ketemu = res?.pasien || [];
      setDaftar(ketemu);

      if (ketemu.length === 1) await pilih(ketemu[0]);

      // PCare selalu dicek untuk NIK/kartu lengkap: peserta Prolanis/PRB aktif membuat
      // penjamin otomatis BPJS (lihat halaman pendaftaran).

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
      {patient ? (
        <div className="flex items-center justify-between gap-2 rounded border border-teal-200 bg-teal-50/60 px-2.5 py-1.5 text-[12px]">
          <span className="min-w-0 truncate">
            Pasien terpilih: <b>{patient.nama}</b>
            <span className="tnum text-muted-foreground"> · {patient.no_rm || "tanpa RM"}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setPcare(null);
              setDaftar([]);
              onClear?.();
            }}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded border border-border bg-white px-2.5 text-[12px] font-semibold hover:bg-muted"
          >
            <X className="h-3.5 w-3.5" />
            Ganti pasien
          </button>
        </div>
      ) : (
        <form onSubmit={jalankan} className="flex flex-wrap items-end gap-2">
          <label className="min-w-[14rem] flex-1">
            <span className="mb-1 block text-[12px] font-semibold text-foreground">
              Cari pasien
            </span>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                className="tnum h-10 pl-8"
                value={kunci}
                autoComplete="off"
                enterKeyHint="search"
                aria-describedby="petunjuk-cari-pasien"
                placeholder="Nama, RM, NIK, atau no. BPJS"
                onChange={(e) => {
                  setKunci(e.target.value.slice(0, 80));
                  setPesan("");
                }}
                onKeyDown={(e) => {
                  if (!saran.length) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setFokusDaftar((i) => Math.min(i + 1, saran.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setFokusDaftar((i) => Math.max(i - 1, 0));
                  }
                }}
              />
            </span>
          </label>
          <div className="flex gap-2">
            <Button type="submit" className="h-10 gap-1.5 text-[13px]" disabled={memuat}>
              {memuat ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Cari
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-10 gap-1.5 text-[13px]"
              disabled={sudahTerdaftar.length > 0}
              title={
                sudahTerdaftar.length
                  ? `${jenisNomor} sudah terdaftar — pilih pasien yang ada`
                  : undefined
              }
              onClick={() => onNew?.()}
            >
              <UserPlus className="h-4 w-4" />
              Pasien baru
            </Button>
          </div>
          <p id="petunjuk-cari-pasien" className="w-full text-[11.5px] text-muted-foreground">
            {nomorKunci
              ? angkaKetik.length === 16
                ? "Tekan Cari untuk cek NIK di LIS & BPJS."
                : "Tekan Cari untuk cek peserta BPJS."
              : "NIK 16 digit / kartu 13 digit ikut dicek ke BPJS."}
          </p>
        </form>
      )}

      {!patient && sudahTerdaftar.length && daftar.length < 2 ? (
        <div
          role="alert"
          className="rounded border border-red-300 bg-red-50 px-2.5 py-2 text-[12px] text-red-900"
        >
          <p className="flex items-start gap-1.5 font-semibold">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {jenisNomor} {angkaKetik} sudah terdaftar
              {sudahTerdaftar.length > 1
                ? ` pada ${sudahTerdaftar.length} pasien (kemungkinan data ganda)`
                : ""}
              . Pilih pasien di bawah — tidak bisa dibuat pasien baru.
            </span>
          </p>
          <ul className="mt-1.5 divide-y divide-red-200 rounded border border-red-200 bg-white">
            {sudahTerdaftar.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => pilih(p)}
                  className="flex min-h-11 w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-foreground hover:bg-accent"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-semibold">{p.nama}</span>
                    <span className="tnum block text-[11.5px] text-muted-foreground">
                      {p.no_rm || "tanpa RM"} · {formatTanggal(p.tgl_lahir)} · {p.jenis_kelamin}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12px] font-semibold text-primary">
                    Pilih pasien ini
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {!patient &&
      (sedangCari || memuatPasien) &&
      !saran.length &&
      kataCari.length >= 2 &&
      !nomorKunci ? (
        <p className="px-1 text-[12px] text-muted-foreground">Mencari data pasien…</p>
      ) : null}

      {!patient && saran.length ? (
        <ul
          className="divide-y divide-border rounded border border-border bg-card"
          aria-label="Pasien yang cocok"
        >
          {saran.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => pilih(p)}
                className={
                  "flex min-h-11 w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left hover:bg-accent " +
                  (i === fokusDaftar ? "bg-accent" : "")
                }
              >
                <span className="min-w-0">
                  <span className="block truncate text-[13.5px] font-semibold">{p.nama}</span>
                  <span className="tnum block text-[11.5px] text-muted-foreground">
                    {p.no_rm || "tanpa RM"} · {formatTanggal(p.tgl_lahir)} · {p.jenis_kelamin}
                    {p.nik ? ` · NIK ${samarkanNomor(p.nik)}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-[12px] font-semibold text-primary">Pilih</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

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
          <p className="text-[12px] font-semibold text-foreground">Pasien baru — isi data manual</p>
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

      {patient ? (
        <KartuPasienLama patient={patient} kunjungan={kunjungan} onUlangi={onUlangi} />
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
