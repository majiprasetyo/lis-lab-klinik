import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Plus, RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input, Field } from "@/components/common/Field";
import { useAuth } from "@/lib/AuthContext";
import { canRegister } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggalWaktu } from "@/lib/format";
import { tanggalJakarta } from "@/lib/waktu";
import { ORDER_STATUS, metaOrder, urutkanOrder } from "@/lib/order-meta";
import { metaBayar } from "@/lib/kasir";
import { metaPcare } from "@/lib/pcare";
import { metaStatusPcare } from "@/lib/pcare-bridging";
import { namaBersapaan } from "@/lib/pasien";
import { SUMBER_PERMINTAAN, metaSumber } from "@/lib/konsul";
import { cn } from "@/lib/utils";

// Order yang alurnya belum tuntas (untuk mode "Belum selesai").
const STATUS_TUNTAS = ["selesai", "diserahkan", "batal"];

// Hanya kolom yang dipakai halaman ini (tabel, saringan, sapaan nama, ekspor), supaya daftar ringan.
// Menampilkan kolom baru? Tambahkan juga di sini, kalau tidak isinya kosong.
const KOLOM_ORDER = [
  "id",
  "no_lab",
  "no_rm",
  "nama_pasien",
  "tgl_lahir",
  "jenis_kelamin",
  "status_perkawinan",
  "tgl_permintaan",
  "prioritas",
  "status",
  "hasil_sebagian",
  "bagian",
  "jumlah_tes",
  "sumber_permintaan",
  "status_bayar",
  "penjamin",
  "pcare_status",
  "pcare_cek_status",
  "pengirim_nama",
  "pengirim_telp",
];

const BATAS_ORDER = 500;

const PRESET_TANGGAL = [
  ["hari", "Hari ini", 0],
  ["7", "7 hari", -6],
  ["30", "30 hari", -29],
];

function Chip({ aktif, onClick, children, ...rest }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold",
        aktif
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:bg-muted"
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Satu label penjamin (BPJS/FKTP) dengan rincian di title, agar sel tidak penuh label. */
function LabelPenjamin({ order: r }) {
  if (r.penjamin === "fktp_mitra") return <StatusBadge tone="orange">FKTP mitra</StatusBadge>;
  if (r.penjamin !== "bpjs") return null;
  const kirim = metaStatusPcare(r.pcare_status);
  const cek = metaPcare(r.pcare_cek_status);
  return (
    <span title={`BPJS · cek peserta: ${cek.label} · PCare: ${kirim.label}`}>
      <StatusBadge tone={kirim.tone}>BPJS · {kirim.label}</StatusBadge>
    </span>
  );
}

export const Route = createFileRoute("/_authed/order/")({
  component: OrderPage,
  head: () => ({ meta: [{ title: "Daftar Kunjungan · LIS Labkes Purwakarta" }] }),
});

function geser(tgl, hari) {
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

function OrderPage() {
  const { user } = useAuth();
  const boleh = canRegister(user);
  const navigate = useNavigate();

  const [mode, setMode] = useState("tanggal");
  const [from, setFrom] = useState(() => geser(tanggalJakarta(), -6));
  const [to, setTo] = useState(() => tanggalJakarta());
  const [status, setStatus] = useState("all");
  const [prioritas, setPrioritas] = useState("all");
  const [bagian, setBagian] = useState("all");
  const [sumber, setSumber] = useState("all");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [kritisBelum, setKritisBelum] = useState(new Set());
  const [terpotong, setTerpotong] = useState(false);
  const [loading, setLoading] = useState(true);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const semua = await daftarAktif(
        "Order",
        mode === "aktif"
          ? { status: { $nin: STATUS_TUNTAS } }
          : { tgl_order: { $gte: from, $lte: to } },
        { sort: "-tgl_permintaan", limit: BATAS_ORDER + 1, fields: KOLOM_ORDER }
      );
      const daftar = semua.slice(0, BATAS_ORDER);
      setTerpotong(semua.length > BATAS_ORDER);
      setRows(daftar);

      const ids = daftar.map((o) => o.id);
      if (!ids.length) {
        setKritisBelum(new Set());
        return;
      }
      const [kritis, laporan] = await Promise.all([
        daftarAktif(
          "Result",
          { order_id: { $in: ids }, is_kritis: true, status: "divalidasi" },
          { limit: 500, fields: ["id", "order_id"] }
        ),
        daftarAktif(
          "CriticalReport",
          { order_id: { $in: ids } },
          { limit: 500, fields: ["id", "result_id"] }
        ),
      ]).catch(() => [[], []]);
      const dilapor = new Set(laporan.map((l) => l.result_id));
      setKritisBelum(new Set(kritis.filter((k) => !dilapor.has(k.id)).map((k) => k.order_id)));
    } finally {
      setLoading(false);
    }
  }, [mode, from, to]);

  useEffect(() => {
    muat();
  }, [muat]);

  const opsiBagian = useMemo(() => {
    const set = new Set();
    rows.forEach((o) =>
      String(o.bagian || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((b) => set.add(b))
    );
    return [...set].sort();
  }, [rows]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows
      .filter((o) => status === "all" || o.status === status)
      .filter((o) => prioritas === "all" || o.prioritas === prioritas)
      .filter((o) => bagian === "all" || String(o.bagian || "").includes(bagian))
      .filter((o) => sumber === "all" || o.sumber_permintaan === sumber)
      .filter((o) => {
        if (!kata) return true;
        return [o.no_lab, o.nama_pasien, o.no_rm].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(kata)
        );
      })
      .sort(urutkanOrder);
  }, [rows, status, prioritas, bagian, sumber, q]);

  const adaSaring =
    status !== "all" || prioritas !== "all" || bagian !== "all" || sumber !== "all" || !!q.trim();
  function resetSaring() {
    setStatus("all");
    setPrioritas("all");
    setBagian("all");
    setSumber("all");
    setQ("");
  }
  const hariIni = tanggalJakarta();
  const presetAktif =
    mode === "tanggal" && to === hariIni
      ? PRESET_TANGGAL.find(([, , h]) => from === geser(hariIni, h))?.[0]
      : null;
  function pilihPreset(h) {
    setMode("tanggal");
    setFrom(geser(hariIni, h));
    setTo(hariIni);
  }

  const jumlahCito = useMemo(() => tampil.filter((o) => o.prioritas === "cito").length, [tampil]);

  const perluUlang = useMemo(
    () => tampil.filter((o) => o.status === "perlu_sampel_ulang").length,
    [tampil]
  );

  const columns = [
    {
      key: "no_lab",
      header: "No. lab",
      sortable: true,
      sortValue: (r) => r.no_lab,
      render: (r) => (
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="tnum font-semibold">{r.no_lab}</span>
            {r.prioritas === "cito" ? <StatusBadge tone="red">CITO</StatusBadge> : null}
          </p>
          {kritisBelum.has(r.id) ? (
            <span className="block whitespace-nowrap">
              <StatusBadge tone="red">Kritis belum dilapor</StatusBadge>
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "nama_pasien",
      header: "Pasien",
      sortable: true,
      sortValue: (r) => r.nama_pasien,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{namaBersapaan(r)}</p>
          <p className="tnum truncate text-[11px] text-muted-foreground">{r.no_rm}</p>
        </div>
      ),
    },
    {
      key: "tgl_permintaan",
      header: "Permintaan",
      className: "hidden md:table-cell",
      sortable: true,
      sortValue: (r) => r.tgl_permintaan,
      render: (r) => (
        <span className="tnum whitespace-nowrap">{formatTanggalWaktu(r.tgl_permintaan)}</span>
      ),
    },
    {
      key: "bagian",
      header: "Bagian",
      className: "hidden lg:table-cell",
      render: (r) => <span className="block max-w-[150px] truncate">{r.bagian || "—"}</span>,
    },
    {
      key: "jumlah_tes",
      header: "Tes",
      className: "hidden 2xl:table-cell",
      width: 56,
      align: "right",
      numeric: true,
      render: (r) => r.jumlah_tes ?? "—",
    },
    {
      key: "sumber_permintaan",
      header: "Sumber",
      className: "hidden 2xl:table-cell",
      render: (r) => {
        const s = metaSumber(r.sumber_permintaan);
        return <StatusBadge tone={s.tone}>{s.label}</StatusBadge>;
      },
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => {
        const m = metaOrder(r.status);
        return (
          <div className="flex flex-col items-start gap-1">
            <span className="whitespace-nowrap">
              <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
            </span>
            {r.hasil_sebagian ? (
              <span className="whitespace-nowrap">
                <StatusBadge tone="yellow">Sebagian selesai</StatusBadge>
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "status_bayar",
      header: "Bayar",
      sortable: true,
      sortValue: (r) => r.status_bayar || "",
      render: (r) => (
        <div className="flex flex-col items-start gap-1 whitespace-nowrap">
          {r.status_bayar ? (
            <StatusBadge tone={metaBayar(r.status_bayar).tone}>
              {metaBayar(r.status_bayar).label}
            </StatusBadge>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
          <LabelPenjamin order={r} />
        </div>
      ),
    },
    {
      key: "pengirim_nama",
      header: "Pengirim",
      className: "hidden lg:table-cell",
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate">{r.pengirim_nama || "—"}</p>
          <p className="tnum truncate text-[11px] text-muted-foreground">{r.pengirim_telp || ""}</p>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Daftar Kunjungan"
        description="Order pemeriksaan laboratorium · cito ditandai merah dan tampil di atas"
        actions={
          boleh ? (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              onClick={() => navigate({ to: "/pendaftaran" })}
            >
              <Plus className="h-3.5 w-3.5" />
              Order baru
            </Button>
          ) : null
        }
      />

      <div className="mb-3 space-y-2 rounded border border-border bg-card p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div role="group" aria-label="Rentang cepat" className="flex flex-wrap gap-1.5">
            {PRESET_TANGGAL.map(([k, l, h]) => (
              <Chip
                key={k}
                aktif={presetAktif === k}
                aria-pressed={presetAktif === k}
                onClick={() => pilihPreset(h)}
              >
                {l}
              </Chip>
            ))}
            <Chip
              aktif={mode === "aktif"}
              aria-pressed={mode === "aktif"}
              title="Semua order yang belum selesai, tanpa batas tanggal"
              onClick={() => setMode((m) => (m === "aktif" ? "tanggal" : "aktif"))}
            >
              Belum selesai
            </Chip>
          </div>
          {adaSaring ? (
            <Button
              variant="outline"
              size="sm"
              className="ml-auto h-8 gap-1.5 text-[12px]"
              onClick={resetSaring}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset saring
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {mode === "tanggal" ? (
            <>
              <Field label="Dari tanggal" className="w-[140px]">
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </Field>
              <Field label="Sampai" className="w-[140px]">
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </Field>
            </>
          ) : null}
          <Field label="Status" className="w-[150px]">
            <select
              className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">Semua status</option>
              {ORDER_STATUS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Prioritas" className="w-[120px]">
            <select
              className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
              value={prioritas}
              onChange={(e) => setPrioritas(e.target.value)}
            >
              <option value="all">Semua</option>
              <option value="cito">CITO</option>
              <option value="rutin">Rutin</option>
            </select>
          </Field>
          <Field label="Bagian" className="w-[170px]">
            <select
              className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
              value={bagian}
              onChange={(e) => setBagian(e.target.value)}
            >
              <option value="all">Semua bagian</option>
              {opsiBagian.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Sumber permintaan" className="w-[180px]">
            <select
              className="h-9 w-full rounded border border-input bg-white px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40"
              value={sumber}
              onChange={(e) => setSumber(e.target.value)}
            >
              <option value="all">Semua sumber</option>
              {SUMBER_PERMINTAAN.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <p className="ml-auto pb-1 text-[11px] text-muted-foreground">
            {tampil.length} order · {jumlahCito} cito
            {perluUlang ? (
              <span className="ml-1 font-semibold text-red-700">
                · {perluUlang} perlu sampel ulang
              </span>
            ) : null}
            {kritisBelum.size ? (
              <span className="ml-1 font-semibold text-red-700">
                · {kritisBelum.size} kritis belum dilapor
              </span>
            ) : null}
          </p>
        </div>
      </div>

      {perluUlang ? (
        <div className="mb-3 flex items-start gap-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {perluUlang} order perlu sampel ulang — buka order untuk membuat spesimen baru dan
            mencetak label.
          </span>
        </div>
      ) : null}

      {terpotong ? (
        <div className="mb-3 flex items-start gap-2 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Hanya {BATAS_ORDER} order terbaru yang ditampilkan.{" "}
            {mode === "aktif"
              ? "Pilih rentang tanggal untuk melihat order yang lebih lama."
              : "Persempit rentang tanggal untuk melihat sisanya."}
          </span>
        </div>
      ) : null}

      <DataTable
        title="Daftar kunjungan & order"
        meta={
          mode === "aktif"
            ? `${tampil.length} order belum selesai (semua tanggal)`
            : `${tampil.length} order pada rentang tanggal terpilih`
        }
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari no. lab, nama, no. RM…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowDanger={(r) =>
          r.prioritas === "cito" || r.status === "perlu_sampel_ulang" || kritisBelum.has(r.id)
        }
        onRowClick={(r) => navigate({ to: "/order/$orderId", params: { orderId: r.id } })}
        exportName="daftar-order"
        emptyTitle="Tidak ada order"
        emptyText="Ubah rentang tanggal atau buat order baru."
      />
    </div>
  );
}
