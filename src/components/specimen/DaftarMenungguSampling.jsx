import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Input } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { daftarAktif } from "@/lib/lab-api";
import { mulaiPollingTerlihat } from "@/lib/polling";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/AuthContext";
import { infoTabung, perluPuasa, urutOrderOfDraw } from "@/lib/order-of-draw";
import { PilihanTampilan, gayaBesar, useTampilan } from "@/components/common/PilihanTampilan";

/** Bulatan warna tutup tabung + jenis spesimen, urut order of draw. */
function ChipTabung({ jenis, tes }) {
  const t = infoTabung(jenis, tes);
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-1.5 py-px text-[11px]"
      title={t.warna ? `Tutup ${t.warna}` : "Wadah non-darah"}
    >
      <span
        className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/10"
        style={{ background: t.hex || "#e2e8f0" }}
      />
      {jenis}
    </span>
  );
}

/** Status order yang mungkin masih punya spesimen menunggu sampling. */
const STATUS_ANTRE = ["terdaftar", "menunggu_bayar", "sampling", "perlu_sampel_ulang"];
/**
 * Hasil alat bisa masuk lewat bridge sebelum sampling dicatat di LIS; order lalu berstatus
 * "diterima"/"diperiksa" padahal tabungnya masih menunggu sampling. Tetap tampilkan di antrean.
 */
const STATUS_HASIL_DULUAN = ["diterima", "diperiksa"];

/** Order sudah berisi hasil / diterima, tetapi masih ada tabung yang belum dicatat diambil. */
export function hasilDuluan(order) {
  return STATUS_HASIL_DULUAN.includes(order?.status);
}
const BAYAR_OK = ["lunas", "dibebaskan", "ditagihkan"];
const SEGARKAN_MS = 30_000;

export function sudahBayar(order) {
  return BAYAR_OK.includes(order?.status_bayar);
}

/** Cito di atas, lalu yang sudah bayar, lalu yang daftar lebih dulu. */
export function urutAntreSampling(a, b) {
  const ca = a.order.prioritas === "cito" ? 0 : 1;
  const cb = b.order.prioritas === "cito" ? 0 : 1;
  if (ca !== cb) return ca - cb;
  const pa = sudahBayar(a.order) ? 0 : 1;
  const pb = sudahBayar(b.order) ? 0 : 1;
  if (pa !== pb) return pa - pb;
  return String(a.order.created_date || "").localeCompare(String(b.order.created_date || ""));
}

function jamMenit(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

function menitTunggu(iso, sekarang) {
  if (!iso) return 0;
  return Math.max(0, Math.round((sekarang - new Date(iso).getTime()) / 60000));
}

/** Warna lama tunggu: > 30 menit kuning, > 60 menit merah. */
/** Siap diambil: sudah lunas, atau CITO (bayar menyusul). */
function siapAmbil(o) {
  return sudahBayar(o) || o.prioritas === "cito";
}

function warnaTunggu(menit) {
  if (menit > 60) return "font-semibold text-red-700";
  if (menit > 30) return "font-semibold text-amber-700";
  return "text-muted-foreground";
}

/** Kelompokkan order pasien yang sama berdekatan (posisi = order pasien yang paling atas). */
function kelompokPasien(daftar) {
  const urutan = [];
  const per = new Map();
  for (const b of daftar) {
    const k = b.order.patient_id || b.order.no_rm || b.order.id;
    if (!per.has(k)) {
      per.set(k, []);
      urutan.push(k);
    }
    per.get(k).push(b);
  }
  return urutan.flatMap((k) => per.get(k).map((b) => ({ ...b, jumlahPasien: per.get(k).length })));
}

function lamaTunggu(iso, sekarang) {
  if (!iso) return "";
  const menit = Math.max(0, Math.round((sekarang - new Date(iso).getTime()) / 60000));
  if (menit < 60) return `${menit} mnt`;
  const jam = Math.floor(menit / 60);
  if (jam < 24) return `${jam} j ${menit % 60} mnt`;
  return `${Math.floor(jam / 24)} hr`;
}

/**
 * Daftar pasien yang spesimennya masih menunggu sampling. Klik baris = buka order
 * (sama seperti memindai barcode). Disegarkan otomatis tiap 30 detik.
 */
export function DaftarMenungguSampling({ onPilih, aktifId, segarkanKunci, onDimuat }) {
  const { user } = useAuth();
  const [tampilan, ubahTampilan] = useTampilan("antrean-sampling", user);
  const [baris, setBaris] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [cari, setCari] = useState("");
  /** Saring antrean: semua / siap diambil (lunas atau CITO) / belum bayar. */
  const [saring, setSaring] = useState("semua");
  const [sekarang, setSekarang] = useState(() => Date.now());
  const onDimuatRef = useRef(onDimuat);
  useEffect(() => {
    onDimuatRef.current = onDimuat;
  }, [onDimuat]);

  const muat = useCallback(async () => {
    setMemuat(true);
    try {
      const [antre, duluan] = await Promise.all([
        daftarAktif(
          "Order",
          { status: { $in: STATUS_ANTRE } },
          { sort: "-created_date", limit: 300 }
        ),
        daftarAktif(
          "Order",
          { status: { $in: STATUS_HASIL_DULUAN } },
          { sort: "-created_date", limit: 300 }
        ).catch(() => []),
      ]);
      const orders = [...antre, ...duluan];
      const ids = orders.map((o) => o.id);
      const spesimen = ids.length
        ? await daftarAktif(
            "Specimen",
            { order_id: { $in: ids }, status: "menunggu_sampling" },
            { sort: "created_date", limit: 1000 }
          )
        : [];
      const per = new Map();
      for (const s of spesimen) {
        if (!per.has(s.order_id)) per.set(s.order_id, []);
        per.get(s.order_id).push(s);
      }
      // Nama pemeriksaan ditampilkan langsung di antrean (petugas bersarung tangan tidak perlu klik).
      const idAntre = [...per.keys()];
      const items = idAntre.length
        ? await daftarAktif(
            "OrderItem",
            { order_id: { $in: idAntre } },
            { sort: "created_date", limit: 3000 }
          ).catch(() => [])
        : [];
      const tesPer = new Map();
      for (const it of items) {
        if (!tesPer.has(it.order_id)) tesPer.set(it.order_id, []);
        tesPer.get(it.order_id).push(it);
      }
      const hasil = kelompokPasien(
        orders
          // Pasien menolak tindakan → tidak tertahan di antrean sampling.
          .filter((o) => per.has(o.id) && !o.sampling_ditolak)
          .map((o) => ({
            order: o,
            spesimen: [...per.get(o.id)].sort(urutOrderOfDraw),
            tes: tesPer.get(o.id) || [],
          }))
          .sort(urutAntreSampling)
      );
      setBaris(hasil);
      onDimuatRef.current?.(hasil);
      setSekarang(Date.now());
    } catch {
      // Gagal memuat daftar tidak menghalangi pindai barcode.
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => mulaiPollingTerlihat(muat, SEGARKAN_MS), [muat, segarkanKunci]);

  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    const tersaring =
      saring === "semua"
        ? baris
        : baris.filter(({ order: o }) => siapAmbil(o) === (saring === "siap"));
    if (!q) return tersaring;
    return tersaring.filter(({ order: o }) =>
      [o.nama_pasien, o.no_rm, o.no_lab].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q)
      )
    );
  }, [baris, cari, saring]);

  const siap = baris.filter((b) => siapAmbil(b.order)).length;

  return (
    <Panel
      title={`Menunggu sampling · ${baris.length}`}
      description={
        baris.length
          ? "Klik nama pasien atau pindai barcode untuk membuka."
          : "Tidak ada pasien yang menunggu sampling"
      }
      actions={
        <div className="flex items-center gap-1.5">
          <PilihanTampilan nilai={tampilan} onUbah={ubahTampilan} rinci={false} />
          <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={muat}>
            {memuat ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Segarkan
          </Button>
        </div>
      }
    >
      {baris.length ? (
        <div role="radiogroup" aria-label="Saring antrean" className="mb-2 flex flex-wrap gap-1.5">
          {[
            ["semua", "Semua", baris.length],
            ["siap", "Siap diambil", siap],
            ["belum", "Belum bayar", baris.length - siap],
          ].map(([v, l, n]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={saring === v}
              onClick={() => setSaring(v)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold",
                saring === v
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-muted"
              )}
            >
              {l}
              <span
                className={cn(
                  "tnum rounded-full px-1.5 text-[11px]",
                  saring === v ? "bg-white/20" : "bg-muted"
                )}
              >
                {n}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {baris.length > 5 ? (
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari nama, no. RM, atau no. lab"
            className="h-9 pl-8"
          />
        </div>
      ) : null}

      {!baris.length && memuat ? (
        <p className="text-[12px] text-muted-foreground">Memuat…</p>
      ) : null}
      {baris.length && !tampil.length ? (
        <p className="text-[12px] text-muted-foreground">Tidak ada yang cocok.</p>
      ) : null}

      {tampil.length ? (
        <ul
          className="divide-y divide-border rounded border border-border"
          style={gayaBesar(tampilan.besar)}
        >
          <li
            aria-hidden="true"
            className="hidden grid-cols-[minmax(0,1fr)_170px_110px_150px] gap-x-3 bg-muted/50 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground sm:grid"
          >
            <span>Pasien · no. RM · no. lab</span>
            <span>Tabung</span>
            <span>Daftar · lama tunggu</span>
            <span className="text-right">Status</span>
          </li>
          {tampil.map(({ order: o, spesimen, tes, jumlahPasien }, idx) => {
            const namaTes = tes.map((t) => t.test_nama).filter(Boolean);
            const puasa = perluPuasa(namaTes);
            const bayar = sudahBayar(o);
            const menit = menitTunggu(o.created_date, sekarang);
            const lebihSehari = menit > 24 * 60;
            const samaDenganAtas =
              idx > 0 &&
              (tampil[idx - 1].order.patient_id || tampil[idx - 1].order.no_rm) ===
                (o.patient_id || o.no_rm);
            return (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => onPilih(o)}
                  className={cn(
                    "grid w-full grid-cols-2 items-center gap-x-3 gap-y-1 px-3 py-2 text-left hover:bg-muted/60 sm:grid-cols-[minmax(0,1fr)_170px_110px_150px]",
                    aktifId === o.id && "bg-accent/50",
                    samaDenganAtas && "border-l-4 border-l-sky-300 pl-2"
                  )}
                >
                  <span className="col-span-2 min-w-0 sm:col-span-1">
                    <span className="block text-[13px] font-semibold">
                      {samaDenganAtas ? "↳ " : ""}
                      {o.nama_pasien || "—"}
                      {jumlahPasien > 1 && !samaDenganAtas ? (
                        <span className="ml-1.5 rounded bg-sky-100 px-1 py-px text-[10px] font-semibold text-sky-800">
                          {jumlahPasien} order pasien ini
                        </span>
                      ) : null}
                    </span>
                    <span className="tnum block text-[11px] text-muted-foreground">
                      {o.no_rm || "—"} · {o.no_lab || "—"}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-1 text-[12px]">
                    {spesimen.map((s) => (
                      <ChipTabung key={s.id} jenis={s.jenis_spesimen} tes={tes} />
                    ))}
                  </span>
                  <span className="tnum text-[12px]">
                    {jamMenit(o.created_date)}
                    <span
                      className={cn("block text-[11px]", warnaTunggu(menit))}
                      title={
                        lebihSehari
                          ? "Tertunda lebih dari 1 hari. Buka detail order untuk membatalkan atau menggabungkan."
                          : undefined
                      }
                    >
                      {lebihSehari ? "Tertunda " : ""}
                      {lamaTunggu(o.created_date, sekarang)}
                    </span>
                  </span>
                  <span className="col-span-2 flex flex-wrap gap-1 sm:col-span-1 sm:justify-end">
                    {o.prioritas === "cito" ? <StatusBadge tone="red">CITO</StatusBadge> : null}
                    {bayar ? (
                      <StatusBadge tone="green">Siap diambil</StatusBadge>
                    ) : (
                      <StatusBadge tone="yellow">Belum bayar</StatusBadge>
                    )}
                    {hasilDuluan(o) ? (
                      <span title="Hasil alat sudah masuk, tetapi sampling tabung ini belum dicatat. Catat sampling agar waktu ambil & TAT tercatat.">
                        <StatusBadge tone="orange">Hasil sudah masuk</StatusBadge>
                      </span>
                    ) : null}
                    {o.status === "perlu_sampel_ulang" ? (
                      <StatusBadge tone="orange">Sampel ulang</StatusBadge>
                    ) : null}
                    {puasa ? (
                      <span title="Ada pemeriksaan yang memerlukan puasa — tanyakan ke pasien">
                        <StatusBadge tone="yellow">Cek puasa</StatusBadge>
                      </span>
                    ) : null}
                  </span>
                  {namaTes.length ? (
                    <span className="col-span-2 text-[12px] leading-snug text-slate-700 sm:col-span-4">
                      <b className="text-slate-500">Pemeriksaan ({namaTes.length}):</b>{" "}
                      {namaTes.join(", ")}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </Panel>
  );
}
