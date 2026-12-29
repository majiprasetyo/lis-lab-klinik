import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Handshake } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Input } from "@/components/common/Field";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { TombolKirimPcare } from "@/components/pcare/TombolKirimPcare";
import { SerahDialog } from "@/components/order/SerahDialog";
import { metaStatusPcare } from "@/lib/pcare-bridging";
import { metaBayar } from "@/lib/kasir";
import { labelHubungan, labelMediaSerah } from "@/lib/serah";
import { daftarAktifPerBatch, daftarAktifSemua } from "@/lib/lab-api";
import { useAuth } from "@/lib/AuthContext";
import { canSerahHasil } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { formatTanggal, formatTanggalWaktu, hariIniJakarta } from "@/lib/format";

export const Route = createFileRoute("/_authed/serah-hasil")({
  component: SerahHasilPage,
  head: () => ({ meta: [{ title: "Serah Hasil · LIS Labkes Purwakarta" }] }),
});

function geser(tgl, hari) {
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

/** Batas awal/akhir hari (WIB) sebagai ISO UTC, untuk menyaring waktu_serah. */
function awalHariWib(tgl) {
  return new Date(`${tgl}T00:00:00+07:00`).toISOString();
}

/** Jumlah hari sejak order dibuat (dibulatkan ke bawah). */
function hariSejak(iso) {
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}

function cocokCari(q, ...nilai) {
  return nilai.some((v) =>
    String(v || "")
      .toLowerCase()
      .includes(q)
  );
}

const SARING_STATUS = [
  ["semua", "Semua"],
  ["siap", "Siap diserahkan"],
  ["sebagian", "Sebagian selesai"],
];

function cocokStatus(o, saring) {
  if (saring === "siap") return o.status === "selesai";
  if (saring === "sebagian") return o.status !== "selesai";
  return true;
}

/** Chip pilihan tunggal; gaya sama dengan chip saring di Validasi Hasil. */
function ChipPilihan({ label, pilihan, nilai, onPilih, jumlah }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {pilihan.map(([v, l]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={nilai === v}
          onClick={() => onPilih(v)}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold",
            nilai === v
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-foreground hover:bg-muted"
          )}
        >
          {l}
          {jumlah?.[v] != null ? (
            <span
              className={cn(
                "tnum rounded-full px-1.5 text-[11px]",
                nilai === v ? "bg-white/20" : "bg-muted"
              )}
            >
              {jumlah[v]}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

const TAMPILAN = [
  ["belum", "Belum diserahkan"],
  ["sudah", "Sudah diserahkan"],
];

function SerahHasilPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const bolehSerah = canSerahHasil(user);
  const [tampilan, setTampilan] = useState("belum");
  const [from, setFrom] = useState(() => geser(hariIniJakarta(), -30));
  const [to, setTo] = useState(() => hariIniJakarta());
  const [orders, setOrders] = useState([]);
  const [riwayat, setRiwayat] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cari, setCari] = useState("");
  const [saring, setSaring] = useState("semua");
  const [serahOrder, setSerahOrder] = useState(null);

  // Belum diserahkan: semua yang menunggu, tanpa batas tanggal, supaya hasil lama tidak terlupa.
  const muatBelum = useCallback(async () => {
    setLoading(true);
    try {
      const list = await daftarAktifSemua(
        "Order",
        {
          // Selesai = siap diserahkan; diperiksa + hasil_sebagian = hasil sementara bisa dicetak.
          $or: [{ status: "selesai" }, { status: "diperiksa", hasil_sebagian: true }],
        },
        { sort: "tgl_permintaan" }
      );
      setOrders(list);
    } finally {
      setLoading(false);
    }
  }, []);

  const muatSudah = useCallback(async () => {
    setLoading(true);
    try {
      const serah = await daftarAktifSemua(
        "Handover",
        { waktu_serah: { $gte: awalHariWib(from), $lt: awalHariWib(geser(to, 1)) } },
        { sort: "-waktu_serah" }
      );
      const ord = await daftarAktifPerBatch(
        "Order",
        "no_lab",
        serah.map((h) => h.no_lab)
      );
      const perNoLab = new Map(ord.map((o) => [o.no_lab, o]));
      setRiwayat(serah.map((h) => ({ ...h, order: perNoLab.get(h.no_lab) || null })));
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  const muat = tampilan === "belum" ? muatBelum : muatSudah;

  useEffect(() => {
    muat();
  }, [muat]);

  const q = cari.trim().toLowerCase();
  const rowsBelum = useMemo(
    () =>
      orders.filter(
        (o) => cocokStatus(o, saring) && (!q || cocokCari(q, o.no_lab, o.nama_pasien, o.no_rm))
      ),
    [orders, q, saring]
  );
  const rowsSudah = useMemo(
    () =>
      q
        ? riwayat.filter((h) =>
            cocokCari(q, h.no_lab, h.order?.nama_pasien, h.order?.no_rm, h.diserahkan_ke)
          )
        : riwayat,
    [riwayat, q]
  );

  const jumlahSiap = orders.filter((r) => r.status === "selesai").length;

  const kolomPasien = (o) => (
    <div>
      <p className="font-semibold">{o?.nama_pasien || "—"}</p>
      <p className="tnum text-[11px] text-muted-foreground">{o?.no_rm || "—"}</p>
    </div>
  );

  const columnsBelum = [
    {
      key: "no_lab",
      header: "No. Lab",
      sortable: true,
      render: (r) => <span className="tnum whitespace-nowrap font-semibold">{r.no_lab}</span>,
    },
    { key: "nama_pasien", header: "Pasien", sortable: true, render: kolomPasien },
    {
      key: "menunggu",
      header: "Menunggu",
      sortable: true,
      sortValue: (r) => hariSejak(r.tgl_permintaan) ?? -1,
      render: (r) => {
        const h = hariSejak(r.tgl_permintaan);
        return (
          <div className="whitespace-nowrap">
            <p
              className={cn(
                "tnum font-semibold",
                h != null && h >= 7 ? "text-amber-800" : "text-foreground"
              )}
            >
              {h == null ? "—" : h === 0 ? "Hari ini" : `${h} hari`}
            </p>
            <p className="tnum text-[11px] text-muted-foreground">
              {formatTanggalWaktu(r.tgl_permintaan)}
            </p>
          </div>
        );
      },
    },
    {
      key: "bagian",
      className: "hidden lg:table-cell",
      header: "Pemeriksaan",
      render: (r) => (
        <div>
          <p>{r.bagian || "—"}</p>
          <p className="tnum text-[11px] text-muted-foreground">
            {r.jumlah_tes != null ? `${r.jumlah_tes} tes` : "—"}
          </p>
        </div>
      ),
    },
    {
      key: "pengirim_nama",
      header: "Pengirim",
      className: "hidden lg:table-cell",
      render: (r) => r.pengirim_nama || "—",
    },
    {
      key: "status_bayar",
      header: "Bayar",
      sortable: true,
      sortValue: (r) => r.status_bayar || "belum_bayar",
      render: (r) => (
        <span className="whitespace-nowrap">
          <StatusBadge tone={metaBayar(r.status_bayar).tone}>
            {metaBayar(r.status_bayar).label}
          </StatusBadge>
        </span>
      ),
    },
    {
      key: "pcare",
      header: "PCare",
      render: (r) =>
        r.penjamin === "bpjs" ? (
          <div className="flex flex-col items-start gap-1" onClick={(e) => e.stopPropagation()}>
            <StatusBadge tone={metaStatusPcare(r.pcare_status).tone}>
              {metaStatusPcare(r.pcare_status).label}
            </StatusBadge>
            <TombolKirimPcare order={r} onSelesai={muat} />
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "status",
      header: bolehSerah ? "Status / aksi" : "Status",
      sortValue: (r) => (r.status === "selesai" ? 0 : 1),
      render: (r) =>
        r.status !== "selesai" ? (
          <span
            className="whitespace-nowrap"
            title="Sebagian hasil sudah divalidasi; hasil sementara dapat dicetak dari detail order"
          >
            <StatusBadge tone="yellow">Sebagian selesai</StatusBadge>
          </span>
        ) : bolehSerah ? (
          <Button
            size="sm"
            className="h-8 gap-1.5 text-[12px]"
            aria-label={`Serahkan hasil ${r.no_lab}`}
            title="Hasil siap diserahkan"
            onClick={(e) => {
              e.stopPropagation();
              setSerahOrder(r);
            }}
          >
            <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
            Serahkan
          </Button>
        ) : (
          <span className="whitespace-nowrap">
            <StatusBadge tone="green">Siap diserahkan</StatusBadge>
          </span>
        ),
    },
  ];

  const columnsSudah = [
    {
      key: "no_lab",
      header: "No. Lab",
      sortable: true,
      render: (r) => <span className="tnum whitespace-nowrap font-semibold">{r.no_lab}</span>,
    },
    {
      key: "pasien",
      header: "Pasien",
      sortValue: (r) => r.order?.nama_pasien || "",
      sortable: true,
      render: (r) => kolomPasien(r.order),
    },
    {
      key: "diserahkan_ke",
      header: "Diserahkan kepada",
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-semibold">{r.diserahkan_ke || "—"}</p>
          <p className="text-[11px] text-muted-foreground">
            {labelHubungan(r.hubungan)}
            {r.identitas_penerima ? (
              <span className="tnum"> · ID {r.identitas_penerima}</span>
            ) : null}
          </p>
        </div>
      ),
    },
    {
      key: "media",
      header: "Media",
      className: "hidden md:table-cell",
      render: (r) => labelMediaSerah(r.media),
    },
    {
      key: "waktu_serah",
      header: "Waktu serah",
      sortable: true,
      render: (r) => (
        <span className="tnum whitespace-nowrap text-[12px]">
          {formatTanggalWaktu(r.waktu_serah)}
        </span>
      ),
    },
    {
      key: "penyerah_email",
      className: "hidden lg:table-cell",
      header: "Petugas",
      render: (r) => <span className="text-[12px]">{r.penyerah_email || "—"}</span>,
    },
  ];

  const belum = tampilan === "belum";

  return (
    <div>
      <PageHeader
        title="Serah Hasil"
        description="Hasil yang menunggu diambil (termasuk hasil sementara) dan riwayat penyerahan"
        actions={
          <span className="inline-flex items-center gap-1.5 rounded border border-border bg-card px-2 py-1 text-[12px]">
            <Handshake className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span className="tnum font-bold">{jumlahSiap}</span>
            <span className="text-muted-foreground">siap diserahkan</span>
          </span>
        }
      />

      <div className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <ChipPilihan
          label="Tampilan"
          pilihan={TAMPILAN}
          nilai={tampilan}
          onPilih={setTampilan}
          jumlah={{ belum: orders.length }}
        />
        {belum ? (
          <>
            <span className="hidden h-8 w-px bg-border sm:block" aria-hidden="true" />
            <ChipPilihan
              label="Saring status"
              pilihan={SARING_STATUS}
              nilai={saring}
              onPilih={setSaring}
              jumlah={{
                semua: orders.length,
                siap: orders.filter((o) => cocokStatus(o, "siap")).length,
                sebagian: orders.filter((o) => cocokStatus(o, "sebagian")).length,
              }}
            />
          </>
        ) : (
          <>
            <Field label="Diserahkan dari" className="w-[140px]">
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="Sampai" className="w-[140px]">
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </>
        )}
      </div>

      {belum ? (
        <DataTable
          key="belum"
          title="Menunggu diserahkan"
          meta={`${rowsBelum.length} order`}
          columns={columnsBelum}
          rows={rowsBelum}
          loading={loading}
          search={cari}
          onSearchChange={setCari}
          searchPlaceholder="No. Lab, nama, No. RM"
          exportName="serah-hasil-menunggu"
          emptyTitle="Tidak ada hasil yang menunggu diserahkan"
          emptyText="Order muncul di sini setelah seluruh hasil divalidasi dan nilai kritis dilaporkan."
          onRowClick={(r) => navigate({ to: "/order/$orderId", params: { orderId: r.id } })}
        />
      ) : (
        <DataTable
          key="sudah"
          title="Riwayat serah hasil"
          meta={`${formatTanggal(from)} – ${formatTanggal(to)}`}
          columns={columnsSudah}
          rows={rowsSudah}
          loading={loading}
          search={cari}
          onSearchChange={setCari}
          searchPlaceholder="No. Lab, nama, penerima"
          exportName="serah-hasil-riwayat"
          emptyTitle="Belum ada penyerahan pada rentang ini"
          emptyText="Ubah rentang tanggal untuk melihat penyerahan sebelumnya."
          onRowClick={(r) =>
            r.order?.id
              ? navigate({ to: "/order/$orderId", params: { orderId: r.order.id } })
              : undefined
          }
        />
      )}

      <SerahDialog
        open={!!serahOrder}
        onOpenChange={(o) => {
          if (!o) setSerahOrder(null);
        }}
        order={serahOrder}
        onSaved={muatBelum}
      />
    </div>
  );
}
