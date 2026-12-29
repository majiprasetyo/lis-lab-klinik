import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Info, LayoutGrid, List, Lock, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/common/Field";
import { ChipPaket } from "@/components/pendaftaran/ChipPaket";
import { kelompokkanPaket, namaDasarPaket, singkatanIsiPaket } from "@/lib/paket-grup";
import { kataKunciNapza } from "@/lib/katalog-napza";
import { rupiah } from "@/lib/format";
import { ikonBagian } from "@/lib/ikon-bagian";
import { cn } from "@/lib/utils";

const LAINNYA = "Lainnya";
const GRID_KARTU = "grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]";
const ID_CARI = "cari-pemeriksaan";
const KUNCI_TAMPILAN = "lis.pilih_pemeriksaan.tampilan";

function tampilanAwal() {
  try {
    return localStorage.getItem(KUNCI_TAMPILAN) === "formulir" ? "formulir" : "kategori";
  } catch {
    return "kategori";
  }
}

/** Cadangan chip "Sering dipilih" bila riwayat order belum tersedia. */
const CADANGAN_SERING = ["GDS", "GDP", "Kolesterol Total", "Asam Urat", "HbA1c", "Hemoglobin"];

/** Cocokkan kata kunci dengan nama, kode, spesimen, dan kode eksternal (sinonim). */
function cocokKata(t, kata) {
  if (!kata) return true;
  return [
    t.nama,
    t.nama_en,
    t.kode,
    t.jenis_spesimen,
    t.kode_elabkesda,
    t.loinc_code,
    t.loinc_display,
    kataKunciNapza(t),
  ].some((v) =>
    String(v || "")
      .toLowerCase()
      .includes(kata)
  );
}

/**
 * Cocokkan paket: namanya, atau isinya yang hanya bisa dipesan lewat paket (mis. "kokain" →
 * Tes NAPZA). Tes yang bisa dipesan satuan sudah muncul sendiri di hasil pencarian.
 */
function cocokPaket(p, kata, petaTes) {
  if (!kata) return true;
  const nama = `${p.nama || ""} ${namaDasarPaket(p)}`.toLowerCase();
  if (nama.includes(kata)) return true;
  return (Array.isArray(p.test_kode) ? p.test_kode : []).some((kode) => {
    const t = petaTes.get(kode);
    return t && t.dapat_dipesan === false && cocokKata(t, kata);
  });
}

/** Checklist cepat pemeriksaan (paket + satuan) seperti formulir permintaan lab kertas. */
export function PilihPemeriksaan({
  tests = [],
  paket = [],
  loading,
  selected = {},
  paketDipilih = {},
  dariPaket,
  peringatan = [],
  penjamin = "umum",
  seringKode = [],
  seringPaketKode = [],
  onToggleTest,
  onTogglePaket,
  tawaran = null,
}) {
  const [q, setQ] = useState("");
  const [hanyaDijamin, setHanyaDijamin] = useState(false);
  const [sorot, setSorot] = useState(0);
  const [tampilan, setTampilanState] = useState("kategori");
  const [katAktif, setKatAktif] = useState("");
  const kartu = tampilan === "kategori";

  useEffect(() => setTampilanState(tampilanAwal()), []);

  function setTampilan(v) {
    setTampilanState(v);
    try {
      localStorage.setItem(KUNCI_TAMPILAN, v);
    } catch {
      /* abaikan */
    }
  }

  const bpjs = penjamin === "bpjs";

  // Pintasan "/" = fokus ke kolom cari tes (bila tidak sedang mengetik di isian lain).
  useEffect(() => {
    function onKey(e) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = document.activeElement;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable)
        return;
      e.preventDefault();
      const cari = document.getElementById(ID_CARI);
      cari?.focus();
      cari?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Tes nonaktif di master tidak ditampilkan.
  const aktifTes = useMemo(() => tests.filter((t) => t.aktif !== false), [tests]);
  const petaTes = useMemo(() => new Map(aktifTes.map((t) => [t.kode, t])), [aktifTes]);
  // Parameter hasil (dapat_dipesan = false) tidak tampil sebagai pilihan — ikut lewat paket.
  const bisaDipesan = useMemo(() => aktifTes.filter((t) => t.dapat_dipesan !== false), [aktifTes]);

  const petaPeringatan = useMemo(() => {
    const map = new Map();
    peringatan.forEach((p) => {
      if (!map.has(p.kode)) map.set(p.kode, []);
      map.get(p.kode).push(p);
    });
    return map;
  }, [peringatan]);

  /** Paket asal tiap tes — klik tes paket berarti melepas paketnya. */
  const paketPerKode = useMemo(() => {
    const map = new Map();
    Object.values(paketDipilih).forEach((p) => {
      (Array.isArray(p.test_kode) ? p.test_kode : []).forEach((kode) => {
        if (!map.has(kode)) map.set(kode, []);
        map.get(kode).push(p);
      });
    });
    return map;
  }, [paketDipilih]);

  const terpilihSet = useMemo(() => {
    const set = new Set(Object.keys(selected));
    dariPaket?.forEach?.((_, kode) => set.add(kode));
    return set;
  }, [selected, dariPaket]);

  const kategori = useMemo(() => {
    const set = new Set();
    bisaDipesan.forEach((t) => set.add(t.bagian || LAINNYA));
    return [...set].sort((a, b) => a.localeCompare(b, "id"));
  }, [bisaDipesan]);

  const jumlahKategori = useMemo(() => {
    const map = new Map();
    terpilihSet.forEach((kode) => {
      const t = petaTes.get(kode);
      if (!t) return;
      const k = t.bagian || LAINNYA;
      map.set(k, (map.get(k) || 0) + 1);
    });
    return map;
  }, [terpilihSet, petaTes]);

  const kata = q.trim().toLowerCase();

  const petaBagian = useMemo(() => new Map(tests.map((t) => [t.kode, t.bagian])), [tests]);

  /** Chip paket per grup — kolom cari juga menyaring nama paket/varian. */
  const grupPaketTampil = useMemo(() => {
    const semua = kelompokkanPaket(paket, petaBagian);
    if (!kata) return semua;
    return semua
      .map((g) => ({
        grup: g.grup,
        dasar: g.dasar.filter((d) => d.varian.some((p) => cocokPaket(p, kata, petaTes))),
      }))
      .filter((g) => g.dasar.length);
  }, [paket, petaBagian, kata, petaTes]);

  /** Paket/varian yang paling sering dipakai (90 hari terakhir). */
  const seringPaketTampil = useMemo(() => {
    const petaKode = new Map(paket.map((p) => [p.kode || p.id, p]));
    return (seringPaketKode || [])
      .map((kode) => petaKode.get(kode))
      .filter(Boolean)
      .filter((p) => cocokPaket(p, kata, petaTes));
  }, [seringPaketKode, paket, kata, petaTes]);

  /** Paket yang sudah tampil di "Paket sering dipakai" tidak diulang di grupnya. */
  const grupPaketSisa = useMemo(() => {
    const sudah = new Set(seringPaketTampil.map((p) => p.kode || p.id));
    if (!sudah.size) return grupPaketTampil;
    return grupPaketTampil
      .map((g) => ({
        grup: g.grup,
        dasar: g.dasar.filter((d) => d.varian.some((p) => !sudah.has(p.kode || p.id))),
      }))
      .filter((g) => g.dasar.length);
  }, [grupPaketTampil, seringPaketTampil]);

  const paketCocok = kata ? paket.filter((p) => cocokPaket(p, kata, petaTes)) : [];

  const hasil = useMemo(
    () =>
      bisaDipesan.filter((t) => {
        if (bpjs && hanyaDijamin && !t.dijamin_bpjs) return false;
        return cocokKata(t, kata);
      }),
    [bisaDipesan, bpjs, hanyaDijamin, kata]
  );

  const grup = useMemo(() => {
    const map = new Map(kategori.map((k) => [k, []]));
    hasil.forEach((t) => {
      const k = t.bagian || LAINNYA;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(t);
    });
    return [...map.entries()].filter(([, daftar]) => daftar.length);
  }, [hasil, kategori]);

  // Urutan sorot keyboard mengikuti urutan tampil (per kategori).
  const urutTampil = useMemo(() => grup.flatMap(([, daftar]) => daftar), [grup]);
  const indeks = useMemo(() => new Map(urutTampil.map((t, i) => [t.kode, i])), [urutTampil]);

  /** Nama paket terpilih yang mengisi tes di tiap kategori — jadi badge di judul grup. */
  const paketPerKategori = useMemo(() => {
    const map = new Map();
    paketPerKode.forEach((daftar, kode) => {
      const k = petaTes.get(kode)?.bagian || LAINNYA;
      if (!map.has(k)) map.set(k, new Set());
      daftar.forEach((p) => map.get(k).add(p.nama));
    });
    return map;
  }, [paketPerKode, petaTes]);

  /** Satu baris tes bercentang; `denganTarif` = tampilkan tarif di kanan (tampilan per kategori). */
  function barisTes(t, denganTarif) {
    const aktif = terpilihSet.has(t.kode);
    const asalPaket = paketPerKode.get(t.kode) || [];
    const terkunci = asalPaket.length > 0;
    const kritis = (petaPeringatan.get(t.kode) || []).filter((p) => p.jenis !== "tidak_dijamin");
    const tidakDijamin = bpjs && !t.dijamin_bpjs;
    const disorot = kata && indeks.get(t.kode) === sorot;
    const tarif = bpjs ? t.tarif_bpjs : t.tarif;
    const itemSks = Array.isArray(t.dasar_surat) && t.dasar_surat.includes("sehat_jasmani");
    return (
      <li key={t.kode}>
        <label
          title={
            terkunci
              ? `Termasuk paket ${asalPaket.map((p) => p.nama).join(", ")} — lepas paketnya untuk mengubah`
              : `${t.kode} · ${t.jenis_spesimen || "spesimen —"} · Rp ${rupiah(tarif)}`
          }
          className={cn(
            "flex items-start gap-2 rounded transition",
            denganTarif ? "rounded-lg border px-3 py-2" : "px-1 py-[3px]",
            denganTarif && (aktif ? "border-sky-200" : "border-transparent"),
            terkunci ? "cursor-not-allowed" : "cursor-pointer hover:bg-muted/70",
            aktif && (denganTarif ? "bg-sky-50" : "bg-accent"),
            tidakDijamin && !aktif && "opacity-60",
            disorot && "ring-2 ring-teal-500/60"
          )}
        >
          <input
            type="checkbox"
            checked={aktif}
            disabled={terkunci}
            onChange={() => pilihTes(t)}
            className={cn(
              "shrink-0 accent-[hsl(var(--primary))]",
              denganTarif ? "mt-[1px] h-[18px] w-[18px]" : "mt-[3px] h-3.5 w-3.5"
            )}
          />
          <span
            className={cn(
              "min-w-0 flex-1 leading-snug text-foreground",
              denganTarif ? "text-[14px]" : "text-[13px]",
              aktif && "font-semibold"
            )}
          >
            {t.nama}
            {denganTarif ? (
              <span
                className={cn(
                  "tnum mt-0.5 block text-[12px] font-normal",
                  tarif || terkunci || bpjs || itemSks
                    ? "text-muted-foreground"
                    : "font-medium text-amber-700"
                )}
              >
                {tarif
                  ? `Rp ${rupiah(tarif)}`
                  : terkunci
                    ? "Dalam paket"
                    : bpjs
                      ? "Tanpa tarif BPJS"
                      : itemSks
                        ? "Rp 0 (lewat paket SKS)"
                        : "Belum bertarif"}
              </span>
            ) : null}
          </span>
          {terkunci ? (
            <Lock className="mt-[3px] h-3 w-3 shrink-0 text-sky-700" aria-label="Dari paket" />
          ) : null}
          {tidakDijamin ? (
            <Info
              title="Tidak dijamin BPJS non kapitasi"
              className="mt-[3px] h-3 w-3 shrink-0 text-muted-foreground"
            />
          ) : null}
          {kritis.length ? (
            <AlertTriangle
              title={kritis.map((p) => p.pesan).join(" · ")}
              className="mt-[2px] h-3.5 w-3.5 shrink-0 text-yellow-500"
            />
          ) : null}
        </label>
      </li>
    );
  }

  /** Ikon paket mengikuti bagian tes pertamanya. */
  function ikonPaket(p) {
    const kode = Array.isArray(p?.test_kode) ? p.test_kode[0] : "";
    return ikonBagian(petaBagian.get(kode) || p?.nama);
  }

  /** "Pilih Semua" satu kategori: centang semua yang belum, atau lepas semua bila sudah lengkap. */
  function pilihSemua(daftar, centang) {
    daftar.forEach((t) => {
      if (terpilihSet.has(t.kode) !== centang) onToggleTest(t);
    });
  }

  const sering = useMemo(() => {
    const riwayat = (seringKode || [])
      .map((kode) => petaTes.get(kode))
      .filter((t) => t && t.dapat_dipesan !== false);
    if (riwayat.length) return riwayat;
    return CADANGAN_SERING.map((nama) =>
      bisaDipesan.find(
        (t) =>
          t.nama.toLowerCase() === nama.toLowerCase() ||
          String(t.kode || "").toLowerCase() === nama.toLowerCase()
      )
    ).filter(Boolean);
  }, [seringKode, petaTes, bisaDipesan]);

  /** Klik satu tes: tes dari paket melepas paketnya, tes satuan dicentang/lepas. */
  function pilihTes(t) {
    const asal = paketPerKode.get(t.kode);
    if (asal?.length) {
      toast.info(
        `${t.nama} sudah termasuk paket ${asal.map((p) => p.nama).join(", ")} — lepas paketnya untuk mengubah.`
      );
      return;
    }
    onToggleTest(t);
  }

  /** Pilih satu varian paket — varian lain dengan nama dasar sama dilepas. */
  function pilihVarian(p) {
    const dasar = namaDasarPaket(p);
    const kunci = p.kode || p.id;
    Object.values(paketDipilih).forEach((lama) => {
      if ((lama.kode || lama.id) !== kunci && namaDasarPaket(lama) === dasar) {
        onTogglePaket(lama);
      }
    });
    if (!paketDipilih[kunci]) onTogglePaket(p);
  }

  /** Chip paket cepat: lepas bila aktif, selain itu pilih (varian lain dilepas). */
  function pilihPaketCepat(p) {
    if (paketDipilih[p.kode || p.id]) onTogglePaket(p);
    else pilihVarian(p);
  }

  function onKeyDown(e) {
    if (e.key === "Escape") {
      setQ("");
      setSorot(0);
      return;
    }
    if (!urutTampil.length) {
      // Hanya paket yang cocok: Enter memilih paket itu bila memang cuma satu.
      if (e.key === "Enter" && kata) {
        e.preventDefault();
        if (paketCocok.length !== 1) return;
        if (!paketDipilih[paketCocok[0].kode || paketCocok[0].id]) pilihVarian(paketCocok[0]);
        setQ("");
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSorot((i) => Math.min(i + 1, urutTampil.length - 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSorot((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const t = urutTampil[sorot] || urutTampil[0];
      if (!t) return;
      pilihTes(t);
      setQ("");
      setSorot(0);
      document.getElementById(ID_CARI)?.focus();
    }
  }

  return (
    <div className="space-y-3">
      {/* 1. Kolom cari = cara utama memilih tes */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative block min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            id={ID_CARI}
            className="h-10 pl-7 text-[13px]"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSorot(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Cari pemeriksaan atau paket… (tekan / untuk ke sini, Enter untuk centang)"
            autoComplete="off"
          />
        </label>
        <div
          role="radiogroup"
          aria-label="Tampilan daftar pemeriksaan"
          className="flex rounded-lg border border-border bg-muted/50 p-0.5"
        >
          {[
            ["kategori", "Per kategori", LayoutGrid],
            ["formulir", "Formulir", List],
          ].map(([v, label, Ikon]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={tampilan === v}
              onClick={() => setTampilan(v)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-[12px] font-semibold transition",
                tampilan === v
                  ? "bg-primary text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Ikon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
        {bpjs ? (
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-foreground">
            <input
              type="checkbox"
              checked={hanyaDijamin}
              onChange={(e) => setHanyaDijamin(e.target.checked)}
              className="h-3.5 w-3.5 accent-teal-600"
            />
            Hanya yang dijamin BPJS
          </label>
        ) : null}
      </div>

      {/* 2. Paket & sering dipilih */}
      <div className="space-y-2">
        {paket.length && kartu && (seringPaketTampil.length || grupPaketSisa.length) ? (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[15px] font-bold text-foreground">
              <Star className="h-4 w-4 text-primary" />
              Paket / Pemeriksaan Populer
            </p>
            <div className={GRID_KARTU}>
              {seringPaketTampil.map((p) => {
                const kunci = p.kode || p.id;
                return (
                  <ChipPaket
                    key={kunci}
                    dasar={namaDasarPaket(p)}
                    varian={[p]}
                    aktifKode={paketDipilih[kunci] ? kunci : ""}
                    onToggle={pilihPaketCepat}
                    onPilihVarian={pilihVarian}
                    kartu
                    ikon={ikonPaket(p)}
                    isiSingkat={singkatanIsiPaket(p, petaTes)}
                  />
                );
              })}
              {grupPaketSisa.flatMap((g) =>
                g.dasar.map((d) => {
                  const aktif = d.varian.find((p) => paketDipilih[p.kode || p.id]);
                  return (
                    <ChipPaket
                      key={`${g.grup}-${d.nama}`}
                      dasar={d.nama}
                      varian={d.varian}
                      aktifKode={aktif ? aktif.kode || aktif.id : ""}
                      onToggle={onTogglePaket}
                      onPilihVarian={pilihVarian}
                      kartu
                      ikon={ikonPaket(d.varian[0])}
                      isiSingkat={singkatanIsiPaket(aktif || d.varian[0], petaTes)}
                    />
                  );
                })
              )}
            </div>
          </div>
        ) : null}
        {paket.length && !kartu ? (
          <div className="space-y-2">
            {seringPaketTampil.length ? (
              <div>
                <p
                  className={cn(
                    "mb-1 font-bold",
                    kartu
                      ? "flex items-center gap-1.5 text-[14px] text-foreground"
                      : "text-[11px] uppercase tracking-wide text-muted-foreground"
                  )}
                >
                  {kartu ? <Star className="h-4 w-4 text-primary" /> : null}
                  {kartu ? "Paket / Pemeriksaan Populer" : "Paket sering dipakai"}
                </p>
                <div className={kartu ? GRID_KARTU : "flex flex-wrap gap-1.5"}>
                  {seringPaketTampil.map((p) => {
                    const kunci = p.kode || p.id;
                    return (
                      <ChipPaket
                        key={kunci}
                        dasar={namaDasarPaket(p)}
                        varian={[p]}
                        aktifKode={paketDipilih[kunci] ? kunci : ""}
                        onToggle={pilihPaketCepat}
                        onPilihVarian={pilihVarian}
                        kartu={kartu}
                        ikon={ikonPaket(p)}
                        isiSingkat={singkatanIsiPaket(p, petaTes)}
                      />
                    );
                  })}
                </div>
              </div>
            ) : null}

            {grupPaketSisa.map((g) => (
              <div key={g.grup}>
                <p
                  className={cn(
                    "mb-1 font-bold",
                    kartu
                      ? "text-[13px] text-foreground"
                      : "text-[11px] uppercase tracking-wide text-muted-foreground"
                  )}
                >
                  {kartu ? `Paket ${g.grup}` : g.grup}
                </p>
                <div className={kartu ? GRID_KARTU : "flex flex-wrap gap-1.5"}>
                  {g.dasar.map((d) => {
                    const aktif = d.varian.find((p) => paketDipilih[p.kode || p.id]);
                    return (
                      <ChipPaket
                        key={d.nama}
                        dasar={d.nama}
                        varian={d.varian}
                        aktifKode={aktif ? aktif.kode || aktif.id : ""}
                        onToggle={onTogglePaket}
                        onPilihVarian={pilihVarian}
                        kartu={kartu}
                        ikon={ikonPaket(d.varian[0])}
                        isiSingkat={singkatanIsiPaket(aktif || d.varian[0], petaTes)}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {tawaran}

        <div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            Sering dipilih
          </p>
          <div className="flex flex-wrap gap-1.5">
            {sering.map((t) => {
              const aktif = terpilihSet.has(t.kode);
              return (
                <button
                  key={t.kode}
                  type="button"
                  onClick={() => pilihTes(t)}
                  aria-pressed={aktif}
                  title={`${t.kode} · ${t.jenis_spesimen || "spesimen —"}`}
                  className={cn(
                    "rounded border px-2 py-0.5 text-[11px] font-semibold transition",
                    aktif
                      ? "border-teal-600 bg-teal-600 text-white"
                      : "border-border bg-card hover:bg-muted"
                  )}
                >
                  {t.nama}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {loading ? (
        <p className="text-[12px] text-muted-foreground">Memuat master pemeriksaan…</p>
      ) : !bisaDipesan.length ? (
        <p className="rounded border border-dashed border-border px-2 py-2 text-[12px] text-muted-foreground">
          Master pemeriksaan masih kosong. Isi terlebih dahulu di menu Master Pemeriksaan.
        </p>
      ) : !hasil.length ? (
        <p className="rounded border border-dashed border-border px-2 py-2 text-[12px] text-muted-foreground">
          {!paketCocok.length
            ? "Tidak ada pemeriksaan yang cocok."
            : paketCocok.length === 1
              ? "Tersedia sebagai paket di atas. Klik paketnya, atau tekan Enter."
              : "Tersedia sebagai paket di atas. Klik paketnya untuk memilih."}
        </p>
      ) : null}

      {/* 3a. Per kategori: menu kategori di kiri, tes + tarif dua kolom di kanan. */}
      {grup.length && kartu ? (
        <TampilanKategori
          grup={grup}
          kata={kata}
          katAktif={katAktif}
          setKatAktif={setKatAktif}
          jumlahKategori={jumlahKategori}
          paketPerKategori={paketPerKategori}
          barisTes={(t) => barisTes(t, true)}
          pilihSemua={pilihSemua}
          terpilihSet={terpilihSet}
          paketPerKode={paketPerKode}
        />
      ) : null}

      {/* 3b. Formulir: semua kategori terbuka berkolom seperti formulir kertas (e-Labkesda). */}
      {grup.length && !kartu ? (
        <div
          className="rounded-lg border border-border bg-card px-4 py-3"
          style={{ columnWidth: "230px", columnGap: "2rem" }}
        >
          {grup.map(([nama, daftar]) => {
            const dipilih = jumlahKategori.get(nama) || 0;
            const dariPaketNama = [...(paketPerKategori.get(nama) || [])];
            const bisaUbah = daftar.filter((t) => !(paketPerKode.get(t.kode) || []).length);
            const semua = bisaUbah.length > 0 && bisaUbah.every((t) => terpilihSet.has(t.kode));
            const sebagian = !semua && bisaUbah.some((t) => terpilihSet.has(t.kode));
            return (
              <section key={nama} className="mb-4 break-inside-avoid">
                <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <h4 className="text-[13px] font-bold uppercase tracking-wide text-foreground">
                    {nama}
                  </h4>
                  <label className="inline-flex cursor-pointer items-center gap-1 text-[12px] italic text-muted-foreground hover:text-foreground">
                    <input
                      type="checkbox"
                      checked={semua}
                      ref={(el) => {
                        if (el) el.indeterminate = sebagian;
                      }}
                      disabled={!bisaUbah.length}
                      onChange={() => pilihSemua(bisaUbah, !semua)}
                      className="h-3.5 w-3.5 accent-teal-600"
                    />
                    Pilih Semua
                  </label>
                  {dipilih ? (
                    <span className="tnum rounded bg-teal-600 px-1.5 text-[10px] font-semibold text-white">
                      {dipilih}
                    </span>
                  ) : null}
                </div>
                {dariPaketNama.length ? (
                  <p className="mb-1 flex flex-wrap gap-1">
                    {dariPaketNama.map((n) => (
                      <span
                        key={n}
                        className="rounded bg-sky-100 px-1.5 text-[10px] font-semibold text-sky-800"
                      >
                        Paket: {n}
                      </span>
                    ))}
                  </p>
                ) : null}
                <ul>{daftar.map((t) => barisTes(t, false))}</ul>
              </section>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/** Tampilan per kategori: daftar kategori di kiri, isi kategori terpilih (dua kolom bertarif) di kanan. */
function TampilanKategori({
  grup,
  kata,
  katAktif,
  setKatAktif,
  jumlahKategori,
  paketPerKategori,
  barisTes,
  pilihSemua,
  terpilihSet,
  paketPerKode,
}) {
  const nama = grup.some(([n]) => n === katAktif) ? katAktif : grup[0][0];
  // Saat mencari: tampilkan semua hasil yang cocok, dikelompokkan per kategori.
  const tampil = kata ? grup : grup.filter(([n]) => n === nama);

  return (
    <div className="grid overflow-hidden rounded-xl border border-border bg-card md:grid-cols-[250px_minmax(0,1fr)]">
      <nav className="border-b border-border p-3 md:border-b-0 md:border-r">
        <p className="mb-2 px-1 text-[13px] font-bold text-foreground">Kategori Pemeriksaan</p>
        <ul className="flex gap-1 overflow-x-auto md:block md:space-y-0.5 md:overflow-visible">
          {grup.map(([n, daftar]) => {
            const Ikon = ikonBagian(n);
            const aktif = !kata && n === nama;
            const dipilih = jumlahKategori.get(n) || 0;
            return (
              <li key={n} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setKatAktif(n)}
                  aria-current={aktif ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition",
                    aktif
                      ? "bg-sky-100 font-semibold text-primary"
                      : "text-foreground hover:bg-muted"
                  )}
                >
                  <Ikon className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 leading-tight">{n}</span>
                  {dipilih ? (
                    <span className="tnum rounded-full bg-primary px-1.5 text-[11px] font-semibold text-white">
                      {dipilih}
                    </span>
                  ) : null}
                  <span className="tnum rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground">
                    {daftar.length}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="min-w-0 space-y-4 p-4">
        {tampil.map(([n, daftar]) => {
          const bisaUbah = daftar.filter((t) => !(paketPerKode.get(t.kode) || []).length);
          const semua = bisaUbah.length > 0 && bisaUbah.every((t) => terpilihSet.has(t.kode));
          const sebagian = !semua && bisaUbah.some((t) => terpilihSet.has(t.kode));
          const dariPaketNama = [...(paketPerKategori.get(n) || [])];
          return (
            <section key={n}>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-[18px] font-bold text-foreground">{n}</h4>
                  {dariPaketNama.map((p) => (
                    <span
                      key={p}
                      className="rounded bg-sky-100 px-1.5 text-[11px] font-semibold text-sky-800"
                    >
                      Paket: {p}
                    </span>
                  ))}
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-foreground">
                  <input
                    type="checkbox"
                    checked={semua}
                    ref={(el) => {
                      if (el) el.indeterminate = sebagian;
                    }}
                    disabled={!bisaUbah.length}
                    onChange={() => pilihSemua(bisaUbah, !semua)}
                    className="h-[18px] w-[18px] accent-[hsl(var(--primary))]"
                  />
                  Pilih Semua ({daftar.length})
                </label>
              </div>
              <ul className="grid gap-x-4 gap-y-1 lg:grid-cols-2">{daftar.map(barisTes)}</ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
