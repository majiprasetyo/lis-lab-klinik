import { useMemo, useState } from "react";
import { AlertTriangle, Info, Search } from "lucide-react";
import { Input } from "@/components/common/Field";
import { ChipPaket } from "@/components/pendaftaran/ChipPaket";
import { kelompokkanPaket, namaDasarPaket } from "@/lib/paket-grup";
import { rupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

const SEMUA = "__semua";
const LAINNYA = "Lainnya";
const ID_CARI = "cari-pemeriksaan";

/** Cadangan chip "Sering dipilih" bila riwayat order belum tersedia. */
const CADANGAN_SERING = [
  "GDS",
  "GDP",
  "Kolesterol Total",
  "Asam Urat",
  "HbA1c",
  "Hemoglobin",
];

/** Cocokkan kata kunci dengan nama, kode, spesimen, dan kode eksternal (sinonim). */
function cocokKata(t, kata) {
  if (!kata) return true;
  return [t.nama, t.kode, t.jenis_spesimen, t.kode_elabkesda, t.loinc_code, t.loinc_display].some(
    (v) => String(v || "").toLowerCase().includes(kata)
  );
}

function TabKecil({ aktif, label, jumlah, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={aktif}
      className={cn(
        "flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold transition",
        aktif
          ? "border-teal-600 bg-teal-600 text-white"
          : "border-border bg-card text-foreground hover:bg-muted"
      )}
    >
      {label}
      {jumlah ? (
        <span
          className={cn(
            "tnum rounded px-1 text-[10px]",
            aktif ? "bg-white/25" : "bg-muted text-muted-foreground"
          )}
        >
          {jumlah}
        </span>
      ) : null}
    </button>
  );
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
}) {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState(SEMUA);
  const [hanyaDijamin, setHanyaDijamin] = useState(false);
  const [sorot, setSorot] = useState(0);

  const bpjs = penjamin === "bpjs";

  // Tes nonaktif di master tidak ditampilkan.
  const aktifTes = useMemo(() => tests.filter((t) => t.aktif !== false), [tests]);
  const petaTes = useMemo(() => new Map(aktifTes.map((t) => [t.kode, t])), [aktifTes]);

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
    aktifTes.forEach((t) => set.add(t.bagian || LAINNYA));
    return [...set].sort((a, b) => a.localeCompare(b, "id"));
  }, [aktifTes]);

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
        dasar: g.dasar.filter(
          (d) =>
            d.nama.toLowerCase().includes(kata) ||
            d.varian.some((p) => String(p.nama || "").toLowerCase().includes(kata))
        ),
      }))
      .filter((g) => g.dasar.length);
  }, [paket, petaBagian, kata]);

  /** Paket/varian yang paling sering dipakai (90 hari terakhir). */
  const seringPaketTampil = useMemo(() => {
    const petaKode = new Map(paket.map((p) => [p.kode || p.id, p]));
    return (seringPaketKode || [])
      .map((kode) => petaKode.get(kode))
      .filter(Boolean)
      .filter((p) => !kata || String(p.nama || "").toLowerCase().includes(kata));
  }, [seringPaketKode, paket, kata]);

  const hasil = useMemo(
    () =>
      aktifTes.filter((t) => {
        if (tab !== SEMUA && (t.bagian || LAINNYA) !== tab) return false;
        if (bpjs && hanyaDijamin && !t.dijamin_bpjs) return false;
        return cocokKata(t, kata);
      }),
    [aktifTes, tab, bpjs, hanyaDijamin, kata]
  );

  const grup = useMemo(() => {
    if (tab !== SEMUA) return [[tab, hasil]];
    const map = new Map();
    hasil.forEach((t) => {
      const k = t.bagian || LAINNYA;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(t);
    });
    return [...map.entries()];
  }, [hasil, tab]);

  const indeks = useMemo(() => new Map(hasil.map((t, i) => [t.kode, i])), [hasil]);

  const sering = useMemo(() => {
    const riwayat = (seringKode || []).map((kode) => petaTes.get(kode)).filter(Boolean);
    if (riwayat.length) return riwayat;
    return CADANGAN_SERING.map((nama) =>
      aktifTes.find(
        (t) =>
          t.nama.toLowerCase() === nama.toLowerCase() ||
          String(t.kode || "").toLowerCase() === nama.toLowerCase()
      )
    ).filter(Boolean);
  }, [seringKode, petaTes, aktifTes]);

  /** Klik satu tes: tes dari paket melepas paketnya, tes satuan dicentang/lepas. */
  function pilihTes(t) {
    const asal = paketPerKode.get(t.kode);
    if (asal?.length) {
      asal.forEach((p) => onTogglePaket(p));
      if (selected[t.kode]) onToggleTest(t);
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
    if (!hasil.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSorot((i) => Math.min(i + 1, hasil.length - 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSorot((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const t = hasil[sorot] || hasil[0];
      if (!t) return;
      pilihTes(t);
      setQ("");
      setSorot(0);
      document.getElementById(ID_CARI)?.focus();
    }
  }

  return (
    <div className="space-y-3">
      {/* 1. Baris cepat: paket & sering dipilih */}
      <div className="space-y-2">
        {paket.length ? (
          <div className="space-y-2">
            {seringPaketTampil.length ? (
              <div>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                  Paket sering dipakai
                </p>
                <div className="flex flex-wrap gap-1.5">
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
                      />
                    );
                  })}
                </div>
              </div>
            ) : null}

            {grupPaketTampil.map((g) => (
              <div key={g.grup}>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                  {g.grup}
                </p>
                <div className="flex flex-wrap gap-1.5">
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
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : null}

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

      {/* 2. Kolom cari = penyaring grid */}
      <label className="relative block">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={ID_CARI}
          className="pl-7"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSorot(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Cari pemeriksaan, paket, kode, atau spesimen… (Enter untuk centang)"
          autoComplete="off"
        />
      </label>

      {/* 3. Tab kategori */}
      <div className="flex flex-wrap items-center gap-1">
        <TabKecil
          aktif={tab === SEMUA}
          label="Semua"
          jumlah={terpilihSet.size}
          onClick={() => setTab(SEMUA)}
        />
        {kategori.map((k) => (
          <TabKecil
            key={k}
            aktif={tab === k}
            label={k}
            jumlah={jumlahKategori.get(k) || 0}
            onClick={() => setTab(k)}
          />
        ))}
        {bpjs ? (
          <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-foreground">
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

      {loading ? (
        <p className="text-[12px] text-muted-foreground">Memuat master pemeriksaan…</p>
      ) : !aktifTes.length ? (
        <p className="rounded border border-dashed border-border px-2 py-2 text-[12px] text-muted-foreground">
          Master pemeriksaan masih kosong. Isi terlebih dahulu di menu Master Pemeriksaan.
        </p>
      ) : !hasil.length ? (
        <p className="rounded border border-dashed border-border px-2 py-2 text-[12px] text-muted-foreground">
          Tidak ada pemeriksaan yang cocok.
        </p>
      ) : null}

      {/* 4. Grid checklist per kategori */}
      <div className="space-y-3">
        {grup.map(([nama, daftar]) => (
          <div key={nama}>
            {tab === SEMUA ? (
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                {nama} · {daftar.length}
              </p>
            ) : null}
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 2xl:grid-cols-4">
              {daftar.map((t) => {
                const aktif = terpilihSet.has(t.kode);
                const asalPaket = paketPerKode.get(t.kode) || [];
                const kritis = (petaPeringatan.get(t.kode) || []).filter(
                  (p) => p.jenis !== "tidak_dijamin"
                );
                const tidakDijamin = bpjs && !t.dijamin_bpjs;
                const disorot = kata && indeks.get(t.kode) === sorot;
                return (
                  <label
                    key={t.kode}
                    title={`${t.kode} · ${t.jenis_spesimen || "spesimen —"} · Rp ${rupiah(
                      bpjs ? t.tarif_bpjs : t.tarif
                    )}`}
                    className={cn(
                      "flex cursor-pointer items-center gap-1.5 rounded border px-1.5 py-1 transition",
                      aktif ? "border-teal-300 bg-accent" : "border-border bg-card hover:bg-muted/60",
                      tidakDijamin && !aktif && "opacity-60",
                      disorot && "ring-2 ring-teal-500/60"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={aktif}
                      onChange={() => pilihTes(t)}
                      className="h-3.5 w-3.5 shrink-0 accent-teal-600"
                    />
                    <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-foreground">
                      {t.nama}
                    </span>
                    {asalPaket.length ? (
                      <span
                        title={`Dari paket: ${asalPaket.map((p) => p.nama).join(", ")}`}
                        className="max-w-[64px] shrink-0 truncate rounded bg-sky-100 px-1 text-[9px] font-semibold text-sky-800"
                      >
                        {asalPaket[0].nama}
                      </span>
                    ) : null}
                    {tidakDijamin ? (
                      <Info
                        title="Tidak dijamin BPJS non kapitasi"
                        className="h-3 w-3 shrink-0 text-muted-foreground"
                      />
                    ) : null}
                    {kritis.length ? (
                      <AlertTriangle
                        title={kritis.map((p) => p.pesan).join(" · ")}
                        className="h-3.5 w-3.5 shrink-0 text-yellow-500"
                      />
                    ) : null}
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}