import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Input } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { daftarAktif } from "@/lib/lab-api";
import { cn } from "@/lib/utils";

/** Status order yang mungkin masih punya spesimen menunggu sampling. */
const STATUS_ANTRE = ["terdaftar", "menunggu_bayar", "sampling", "perlu_sampel_ulang"];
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
export function DaftarMenungguSampling({ onPilih, aktifId, segarkanKunci }) {
  const [baris, setBaris] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [cari, setCari] = useState("");
  const [sekarang, setSekarang] = useState(() => Date.now());

  const muat = useCallback(async () => {
    setMemuat(true);
    try {
      const orders = await daftarAktif(
        "Order",
        { status: { $in: STATUS_ANTRE } },
        { sort: "-created_date", limit: 300 }
      );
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
      setBaris(
        orders
          .filter((o) => per.has(o.id))
          .map((o) => ({ order: o, spesimen: per.get(o.id) }))
          .sort(urutAntreSampling)
      );
      setSekarang(Date.now());
    } catch {
      // Gagal memuat daftar tidak menghalangi pindai barcode.
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    muat();
    const t = setInterval(muat, SEGARKAN_MS);
    return () => clearInterval(t);
  }, [muat, segarkanKunci]);

  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    if (!q) return baris;
    return baris.filter(({ order: o }) =>
      [o.nama_pasien, o.no_rm, o.no_lab].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q)
      )
    );
  }, [baris, cari]);

  const siap = baris.filter((b) => sudahBayar(b.order)).length;

  return (
    <Panel
      title={`Menunggu sampling · ${baris.length}`}
      description={
        baris.length
          ? `${siap} siap diambil${baris.length > siap ? ` · ${baris.length - siap} belum bayar` : ""} — klik nama untuk membuka`
          : "Tidak ada pasien yang menunggu sampling"
      }
      actions={
        <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={muat}>
          {memuat ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Segarkan
        </Button>
      }
    >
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
        <ul className="divide-y divide-border rounded border border-border">
          {tampil.map(({ order: o, spesimen }) => {
            const bayar = sudahBayar(o);
            return (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => onPilih(o)}
                  className={cn(
                    "grid w-full grid-cols-2 items-center gap-x-3 gap-y-1 px-3 py-2 text-left hover:bg-muted/60 sm:grid-cols-[minmax(0,1fr)_170px_90px_120px]",
                    aktifId === o.id && "bg-accent/50",
                    !bayar && "opacity-60"
                  )}
                >
                  <span className="col-span-2 min-w-0 sm:col-span-1">
                    <span className="block text-[13px] font-semibold">{o.nama_pasien || "—"}</span>
                    <span className="tnum block text-[11px] text-muted-foreground">
                      {o.no_rm || "—"} · {o.no_lab || "—"}
                    </span>
                  </span>
                  <span className="text-[12px]">
                    {spesimen.length} tabung
                    <span className="block text-[11px] text-muted-foreground">
                      {[...new Set(spesimen.map((s) => s.jenis_spesimen))].join(", ")}
                    </span>
                  </span>
                  <span className="tnum text-[12px]">
                    {jamMenit(o.created_date)}
                    <span className="block text-[11px] text-muted-foreground">
                      {lamaTunggu(o.created_date, sekarang)}
                    </span>
                  </span>
                  <span className="col-span-2 flex flex-wrap gap-1 sm:col-span-1 sm:justify-end">
                    {o.prioritas === "cito" ? <StatusBadge tone="red">CITO</StatusBadge> : null}
                    {bayar ? null : <StatusBadge tone="gray">Belum bayar</StatusBadge>}
                    {o.status === "perlu_sampel_ulang" ? (
                      <StatusBadge tone="orange">Sampel ulang</StatusBadge>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </Panel>
  );
}
