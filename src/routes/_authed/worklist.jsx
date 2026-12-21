import { STATUS_SIAP_PERIKSA, tanpaSpesimen } from "@/lib/spesimen";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BellRing, ClipboardCheck, FileUp, Printer } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Select } from "@/components/common/Field";
import { PrintArea } from "@/components/common/PrintArea";
import { Button } from "@/components/ui/button";
import { ImporHasilAlat } from "@/components/hasil/ImporHasilAlat";
import { daftarAktifPerBatch, daftarAktifSemua } from "@/lib/lab-api";
import { formatJamMenit, formatTanggal, formatTanggalWaktu, hariIniJakarta } from "@/lib/format";
import { urutkanOrder } from "@/lib/order-meta";
import { namaBersapaan } from "@/lib/pasien";
import { useAuth } from "@/lib/AuthContext";
import { canInputHasil } from "@/lib/roles";
import {
  BAGIAN,
  TAB_WORKLIST,
  kodeBagian,
  masukTab,
  progresBagian,
  ringkasPemeriksaan,
  simpanAntreanWorklist,
  statusTat,
  targetTat,
  teksDurasi,
  urutItem,
} from "@/lib/worklist";
import { cn } from "@/lib/utils";
import { PilihanTampilan, gayaBesar, useTampilan } from "@/components/common/PilihanTampilan";
import { tesAlarmKritis } from "@/components/hasil/AlarmKritis";

export const Route = createFileRoute("/_authed/worklist")({
  component: WorklistPage,
  head: () => ({ meta: [{ title: "Worklist Hasil · LIS Labkes Purwakarta" }] }),
});

/** Status order yang masih dikerjakan lab (belum selesai/diserahkan/batal). */
const STATUS_ORDER_TERBUKA = [
  "terdaftar",
  "menunggu_bayar",
  "sampling",
  "diterima",
  "diperiksa",
  "perlu_sampel_ulang",
];
/** Tab yang tetap mengikuti rentang tanggal (riwayat). */
const TAB_IKUT_RENTANG = ["selesai", "all"];

/** Order lama di luar rentang tanggal hanya ikut di tab pekerjaan yang belum selesai. */
function ikutTab(row, key) {
  if (row.luarRentang && TAB_IKUT_RENTANG.includes(key)) return false;
  return masukTab(row.tampilItem, row.hasilMap, key);
}

function geser(tgl, hari) {
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

/** Pilihan bagian terakhir diingat per pengguna (analis hematologi tidak perlu memilih ulang). */
function kunciBagian(user) {
  return `lis.worklist.bagian.${user?.email || "anon"}`;
}

function normJenis(v) {
  return String(v || "")
    .trim()
    .toLowerCase();
}

function waktuSingkat(iso) {
  if (!iso) return "—";
  return formatTanggal(iso) === formatTanggal(new Date().toISOString())
    ? formatJamMenit(iso)
    : `${formatTanggal(iso).slice(0, 5)} ${formatJamMenit(iso)}`;
}

const WARNA_TAT = {
  aman: "text-muted-foreground",
  dekat: "rounded bg-amber-100 px-1 font-semibold text-amber-900",
  lewat: "rounded bg-red-100 px-1 font-bold text-red-800",
};

/** Lembar kerja cetak (A4) untuk order terpilih: tes per bagian + kolom hasil kosong. */
function LembarKerja({ rows, tes }) {
  return (
    <div className="mx-auto w-full max-w-[186mm] bg-white text-[11px] text-black">
      <h1 className="mb-2 text-center text-[13px] font-bold uppercase">Lembar kerja pemeriksaan</h1>
      <p className="mb-3 text-center text-[10px]">
        Dicetak {formatTanggalWaktu(new Date().toISOString())} · {rows.length} order
      </p>
      {rows.map((r) => (
        <div key={r.id} className="mb-3 break-inside-avoid border border-black p-2">
          <p className="font-bold">
            <span className="tnum">{r.no_lab}</span> · {r.nama_pasien} ·{" "}
            <span className="tnum">{r.no_rm}</span>
            {r.prioritas === "cito" ? " · CITO" : ""}
          </p>
          <table className="mt-1 w-full border-collapse">
            <thead>
              <tr className="border-b border-black text-left">
                <th className="w-[14mm]">Bagian</th>
                <th>Pemeriksaan</th>
                <th className="w-[40mm]">Hasil</th>
                <th className="w-[24mm]">Satuan</th>
              </tr>
            </thead>
            <tbody>
              {r.tampilItem.map((i) => (
                <tr key={i.id} className="border-b border-dotted border-slate-400">
                  <td>{kodeBagian(i.bagian)}</td>
                  <td>{i.test_nama}</td>
                  <td />
                  <td>{tes[i.test_kode]?.satuan || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

function WorklistPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const bolehInput = canInputHasil(user);
  const [from, setFrom] = useState(() => geser(hariIniJakarta(), -6));
  const [to, setTo] = useState(() => hariIniJakarta());
  const [bagian, setBagianState] = useState("all");
  const [tab, setTab] = useState("perlu");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [tes, setTes] = useState({});
  const [loading, setLoading] = useState(true);
  const [sekarang, setSekarang] = useState(() => Date.now());
  const [impor, setImpor] = useState(false);
  const [cetak, setCetak] = useState(null);
  const [tampilan, ubahTampilan] = useTampilan("worklist", user);

  useEffect(() => {
    try {
      const v = window.localStorage.getItem(kunciBagian(user));
      if (v) setBagianState(v);
    } catch {
      /* abaikan */
    }
  }, [user]);

  function setBagian(v) {
    setBagianState(v);
    try {
      window.localStorage.setItem(kunciBagian(user), v);
    } catch {
      /* abaikan */
    }
  }

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      // Order dalam rentang tanggal + order lama yang belum selesai (agar pekerjaan tertunda
      // tidak tersembunyi oleh rentang tanggal; hanya tampil di tab yang belum selesai).
      // Memakai paginasi penuh + batching order_id agar OrderItem/Specimen/Result hari ini
      // tidak pernah terpotong batas limit saat volume order 7 hari + tertunda tinggi.
      const [dalamRentang, tertunda] = await Promise.all([
        daftarAktifSemua(
          "Order",
          { tgl_order: { $gte: from, $lte: to }, status: { $ne: "batal" } },
          { sort: "-tgl_permintaan", limit: 1000 }
        ),
        daftarAktifSemua(
          "Order",
          { tgl_order: { $lt: from }, status: { $in: STATUS_ORDER_TERBUKA } },
          { sort: "-tgl_permintaan", limit: 1000 }
        ).catch(() => []),
      ]);
      const orders = [
        ...dalamRentang,
        ...tertunda
          .filter((o) => !dalamRentang.some((d) => d.id === o.id))
          .map((o) => ({ ...o, luarRentang: true })),
      ];
      const ids = orders.map((o) => o.id);
      if (!ids.length) {
        setRows([]);
        return;
      }
      const [items, specimens, results] = await Promise.all([
        daftarAktifPerBatch("OrderItem", "order_id", ids, { sort: "bagian", limit: 2000 }),
        daftarAktifPerBatch("Specimen", "order_id", ids, { sort: "-created_date", limit: 2000 }),
        daftarAktifPerBatch("Result", "order_id", ids, { sort: "-versi", limit: 2000 }),
      ]);
      const kode = [...new Set(items.map((i) => i.test_kode).filter(Boolean))];
      const daftarTes = kode.length
        ? await daftarAktifPerBatch("Test", "kode", kode, { limit: 1000 }).catch(() => [])
        : [];
      const petaTes = Object.fromEntries(daftarTes.map((t) => [t.kode, t]));

      const hasilMap = new Map();
      results
        .filter((r) => r.status !== "direvisi")
        .forEach((r) => {
          const ada = hasilMap.get(r.order_item_id);
          if (!ada || (r.versi || 1) > (ada.versi || 1)) hasilMap.set(r.order_item_id, r);
        });

      const paket = orders
        .map((order) => {
          const diterima = specimens.filter(
            (s) =>
              s.order_id === order.id &&
              (s.status === "diterima" || s.status === "dibuang" || s.status === "sudah_diambil")
          );
          const jenisTerima = new Set(diterima.map((s) => normJenis(s.jenis_spesimen)).filter(Boolean));
          // Pemeriksaan langsung (tanpa spesimen) siap dikerjakan begitu order dibayar.
          const siapLangsung = STATUS_SIAP_PERIKSA.includes(order.status);
          const milik = items
            .filter((i) => {
              if (i.order_id !== order.id) return false;
              if (tanpaSpesimen(i.jenis_spesimen)) return siapLangsung;
              const jenisItem = normJenis(i.jenis_spesimen);
              return jenisItem ? jenisTerima.has(jenisItem) : jenisTerima.size > 0;
            })
            .sort(urutItem(petaTes));
          if (!milik.length) return null;
          const waktuTerima = diterima
            .map((s) => s.waktu_terima || s.waktu_ambil)
            .filter(Boolean)
            .sort()[0];
          return { ...order, daftarItem: milik, hasilMap, waktuTerima: waktuTerima || "" };
        })
        .filter(Boolean)
        .sort(urutkanOrder);

      setTes(petaTes);
      setRows(paket);
      setSekarang(Date.now());
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    muat();
  }, [muat]);

  // TAT berjalan: segarkan tampilan tiap menit.
  useEffect(() => {
    const t = setInterval(() => setSekarang(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  const kandidat = useMemo(
    () =>
      rows
        .map((row) => ({
          ...row,
          tampilItem: row.daftarItem.filter((i) => bagian === "all" || i.bagian === bagian),
        }))
        .filter((row) => row.tampilItem.length > 0),
    [rows, bagian]
  );

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return kandidat
      .filter((row) => ikutTab(row, tab))
      .filter((row) => {
        if (!kata) return true;
        return [row.no_lab, row.nama_pasien, row.no_rm].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(kata)
        );
      });
  }, [kandidat, tab, q]);

  const jumlahTab = useMemo(
    () =>
      Object.fromEntries(
        TAB_WORKLIST.map((t) => [t.key, kandidat.filter((r) => ikutTab(r, t.key)).length])
      ),
    [kandidat]
  );
  const hasilBelum = tampil.reduce(
    (n, r) => n + r.tampilItem.filter((i) => !r.hasilMap.get(i.id)).length,
    0
  );

  function bukaInput(r) {
    simpanAntreanWorklist(tampil);
    navigate({ to: "/input-hasil/$orderId", params: { orderId: r.id } });
  }

  const columns = [
    {
      key: "no_lab",
      header: "Order",
      sortable: true,
      sortValue: (r) => r.no_lab,
      width: 150,
      exportValue: (r) => r.no_lab,
      render: (r) => (
        <div className="space-y-0.5 whitespace-nowrap">
          <p className="tnum flex items-center gap-1 font-semibold">
            {r.no_lab}
            {r.prioritas === "cito" ? <StatusBadge tone="red">CITO</StatusBadge> : null}
            {r.hasil_sebagian ? <StatusBadge tone="yellow">Sebagian selesai</StatusBadge> : null}
          </p>
          <p className="tnum text-[11px] text-muted-foreground">
            Minta {waktuSingkat(r.tgl_permintaan)}
          </p>
        </div>
      ),
    },
    {
      key: "nama_pasien",
      header: "Pasien",
      sortable: true,
      sortValue: (r) => r.nama_pasien,
      exportValue: (r) => `${r.nama_pasien} (${r.no_rm || "-"})`,
      render: (r) => (
        <div className="min-w-0 max-w-[200px]">
          <p className="truncate font-semibold">{namaBersapaan(r)}</p>
          <p className="tnum truncate text-[11px] text-muted-foreground">{r.no_rm}</p>
        </div>
      ),
    },
    {
      key: "tes",
      header: "Pemeriksaan",
      exportValue: (r) => r.tampilItem.map((i) => i.test_nama).join(", "),
      render: (r) => {
        const ringkas = ringkasPemeriksaan(r.tampilItem);
        const rincian = progresBagian(r.tampilItem, r.hasilMap)
          .map(
            (p) =>
              `${p.bagian}: ${r.tampilItem
                .filter((i) => (i.bagian || "Lainnya") === p.bagian)
                .map((i) => i.test_nama)
                .join(", ")}`
          )
          .join("\n");
        if (tampilan.rinci) {
          return (
            <div className="min-w-0 max-w-[420px] space-y-0.5">
              {progresBagian(r.tampilItem, r.hasilMap).map((p) => (
                <p key={p.bagian} className="text-[12px] leading-snug">
                  <b className="text-slate-500">{p.singkat}</b>{" "}
                  {r.tampilItem
                    .filter((i) => (i.bagian || "Lainnya") === p.bagian)
                    .map((i) => i.test_nama)
                    .join(", ")}
                </p>
              ))}
              <p className="tnum text-[11px] text-muted-foreground">
                {r.tampilItem.length} tes · diterima {waktuSingkat(r.waktuTerima)}
              </p>
            </div>
          );
        }
        return (
          <div className="min-w-0 max-w-[340px]" title={rincian}>
            <p className="truncate text-[12px]">{ringkas.map((x) => x.label).join(" · ")}</p>
            <p className="tnum text-[11px] text-muted-foreground">
              {r.tampilItem.length} tes · diterima {waktuSingkat(r.waktuTerima)}
            </p>
          </div>
        );
      },
    },
    {
      key: "progres",
      header: "Terisi per bagian",
      exportValue: (r) =>
        progresBagian(r.tampilItem, r.hasilMap)
          .map((p) => `${p.singkat} ${p.terisi}/${p.total}`)
          .join(" · "),
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {progresBagian(r.tampilItem, r.hasilMap).map((p) => (
            <span
              key={p.bagian}
              title={`${p.bagian}: ${p.terisi} dari ${p.total} tes terisi, ${p.valid} divalidasi`}
              aria-label={`${p.bagian}: ${p.terisi} dari ${p.total} tes terisi, ${p.valid} divalidasi`}
              className={cn(
                "tnum inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold",
                p.valid === p.total
                  ? "border-green-300 bg-green-50 text-green-800"
                  : p.terisi === p.total
                    ? "border-sky-300 bg-sky-50 text-sky-800"
                    : p.terisi
                      ? "border-amber-300 bg-amber-50 text-amber-900"
                      : "border-border bg-muted text-muted-foreground"
              )}
            >
              {p.singkat} {p.terisi}/{p.total}
            </span>
          ))}
        </div>
      ),
    },
    {
      key: "tat",
      header: "TAT",
      sortable: true,
      sortValue: (r) => (r.waktuTerima ? -new Date(r.waktuTerima).getTime() : 0),
      exportValue: (r) =>
        r.waktuTerima ? teksDurasi((sekarang - new Date(r.waktuTerima).getTime()) / 60000) : "",
      render: (r) => {
        if (masukTab(r.tampilItem, r.hasilMap, "selesai")) {
          return <span className="text-[11px] text-green-700">Selesai</span>;
        }
        if (!r.waktuTerima) return <span className="text-[11px] text-muted-foreground">—</span>;
        const menit = (sekarang - new Date(r.waktuTerima).getTime()) / 60000;
        const target = targetTat(r.tampilItem, tes, r.prioritas);
        const st = statusTat(menit, target);
        return (
          <span
            className={cn("tnum whitespace-nowrap text-[12px]", WARNA_TAT[st])}
            title={`Sejak spesimen diterima · target ${teksDurasi(target)}`}
          >
            {teksDurasi(menit)}
          </span>
        );
      },
    },
    {
      key: "aksi",
      header: "",
      width: 72,
      render: (r) => (
        <Button
          size="sm"
          className="h-7 gap-1 px-2 text-[11px]"
          onClick={(e) => {
            e.stopPropagation();
            bukaInput(r);
          }}
        >
          <ClipboardCheck className="h-3 w-3" />
          Input
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Worklist Hasil"
        description="Spesimen yang sudah disampling dan pemeriksaan langsung yang sudah dibayar. CITO tampil paling atas."
        actions={
          bolehInput ? (
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setImpor(true)}>
              <FileUp className="h-4 w-4" /> Impor hasil alat
            </Button>
          ) : null
        }
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Dari tanggal" className="w-[140px]">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Sampai" className="w-[140px]">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Bagian (diingat)" className="w-[180px]">
          <Select value={bagian} onChange={(e) => setBagian(e.target.value)}>
            <option value="all">Semua bagian</option>
            {BAGIAN.map((b) => (
              <option key={b.nama} value={b.nama}>
                {b.nama} ({b.kode})
              </option>
            ))}
          </Select>
        </Field>
        <div className="ml-auto flex flex-col items-end gap-1 pb-0.5">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8"
              onClick={() => tesAlarmKritis()}
              title="Pastikan speaker komputer ini menyala: alarm hasil kritis berbunyi dari sini"
            >
              <BellRing className="h-4 w-4" />
              Tes alarm
            </Button>
            <PilihanTampilan nilai={tampilan} onUbah={ubahTampilan} />
          </div>
          <p className="text-[11px] text-muted-foreground">
            {tampil.length} order · {hasilBelum} hasil belum diisi
          </p>
        </div>
      </div>

      <div style={gayaBesar(tampilan.besar)}>
        <DataTable
          title="Worklist hasil pemeriksaan"
          meta={`${tampil.length} order · ${TAB_WORKLIST.find((t) => t.key === tab)?.label.toLowerCase()}`}
          filters={TAB_WORKLIST.map((t) => ({
            key: t.key,
            label: t.label,
            count: jumlahTab[t.key] ?? 0,
          }))}
          activeFilter={tab}
          onFilterChange={setTab}
          search={q}
          onSearchChange={setQ}
          searchPlaceholder="Cari no. lab / nama / RM"
          columns={columns}
          rows={tampil}
          loading={loading}
          rowDanger={(r) => r.prioritas === "cito"}
          onRowClick={bukaInput}
          bulkActions={(terpilih) => (
            <>
              <button type="button" className="dt-export" onClick={() => setCetak(terpilih)}>
                <span>
                  <Printer aria-hidden="true" />
                  Cetak lembar kerja
                </span>
              </button>
              {bolehInput ? (
                <button type="button" className="dt-export" onClick={() => setImpor(true)}>
                  <span>
                    <FileUp aria-hidden="true" />
                    Impor hasil alat
                  </span>
                </button>
              ) : null}
            </>
          )}
          exportName="worklist-hasil"
          emptyTitle="Tidak ada pemeriksaan"
          emptyText="Coba ubah rentang tanggal, bagian, atau tab. Worklist memuat order yang spesimennya sudah disampling, atau pemeriksaan langsung yang sudah dibayar."
        />
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        Angka pada tab = jumlah order. TAT dihitung sejak sampling spesimen: kuning ≥ 75% target,
        merah melewati target (bawaan cito 60 mnt, rutin 180 mnt bila master tes belum mengisi
        target).
      </p>

      <ImporHasilAlat open={impor} onOpenChange={setImpor} rows={rows} tes={tes} onSelesai={muat} />

      <PrintArea aktif={!!cetak} page="A4" onSelesai={() => setCetak(null)}>
        {cetak ? <LembarKerja rows={cetak} tes={tes} /> : null}
      </PrintArea>
    </div>
  );
}
