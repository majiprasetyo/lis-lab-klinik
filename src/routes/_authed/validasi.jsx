import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCheck,
  ChevronDown,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { TabelHasil } from "@/components/hasil/TabelHasil";
import { LaporKritisDialog } from "@/components/hasil/LaporKritisDialog";
import { TombolKirimPcare } from "@/components/pcare/TombolKirimPcare";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/lib/AuthContext";
import { canLihatFasilitas } from "@/lib/roles";
import { formatJamMenit, formatTanggalWaktu } from "@/lib/format";
import { ringkasValidasiOrder, teksHasil } from "@/lib/hasil";
import { usiaTeks } from "@/lib/waktu";
import { cn } from "@/lib/utils";
import {
  daftarValidasiFn,
  validasiHasilFn,
  validasiMassalNormalFn,
} from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/validasi")({
  component: ValidasiPage,
  head: () => ({ meta: [{ title: "Validasi Hasil · LIS Labkes Purwakarta" }] }),
});

/** "Diverifikasi oleh Ani · 10.21" dari hasil yang menunggu validasi. */
function teksVerifikator(target) {
  const nama = [
    ...new Set(
      target
        .map((i) => i.hasil.verifikator_nama || i.hasil.verifikator_email)
        .filter(Boolean),
    ),
  ];
  const waktu = target
    .map((i) => i.hasil.waktu_verifikasi)
    .filter(Boolean)
    .sort()
    .at(-1);
  if (!nama.length && !waktu) return "";
  return `Diverifikasi${nama.length ? ` oleh ${nama.join(", ")}` : ""}${waktu ? ` · ${formatJamMenit(waktu)}` : ""}`;
}

function KartuOrder({
  paket,
  sip,
  proses,
  prosesMassal,
  onValidasi,
  onSelesaiPcare,
}) {
  const order = paket.order;
  const denganHasil = paket.items.filter((i) => i.hasil);
  const { target, kritis, abnormal, delta, semuaNormal } =
    ringkasValidasiOrder(denganHasil);
  const lainnya = denganHasil.filter((i) => i.hasil.status !== "diverifikasi");
  const [tampilLain, setTampilLain] = useState(false);
  const verifikator = teksVerifikator(target);

  return (
    <div className="rounded-xl border border-slate-200 bg-card shadow-sm">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3.5 py-2.5">
        <p className="tnum text-[13px] font-bold">{order.no_lab}</p>
        {order.prioritas === "cito" ? (
          <StatusBadge tone="red">Cito</StatusBadge>
        ) : null}
        <p className="text-[13px] font-semibold">{order.nama_pasien}</p>
        <span className="text-[11px] text-muted-foreground">
          {order.no_rm} ·{" "}
          {order.jenis_kelamin === "P" ? "Perempuan" : "Laki-laki"} ·{" "}
          {usiaTeks(order.tgl_lahir)}
        </span>
        {semuaNormal ? (
          <StatusBadge tone="green">Semua normal</StatusBadge>
        ) : null}
        {kritis.length ? (
          <StatusBadge tone="red">{kritis.length} kritis</StatusBadge>
        ) : null}
        {abnormal.length ? (
          <StatusBadge tone="yellow">{abnormal.length} abnormal</StatusBadge>
        ) : null}
        {delta.length ? (
          <StatusBadge tone="yellow">{delta.length} delta &gt;50%</StatusBadge>
        ) : null}
        <span className="ml-auto text-[11px] text-muted-foreground">
          {order.tgl_permintaan
            ? formatTanggalWaktu(order.tgl_permintaan)
            : null}
        </span>
        <Button
          size="sm"
          className="h-8 gap-1 px-2.5 text-[12px]"
          disabled={
            !sip?.ok || proses === order.id || prosesMassal || !target.length
          }
          onClick={() => onValidasi(paket, semuaNormal)}
          title={
            !sip?.ok
              ? sip?.alasan
              : semuaNormal
                ? `Validasi langsung ${target.length} hasil normal (1 klik)`
                : `Tinjau & validasi ${target.length} hasil terverifikasi`
          }
        >
          {proses === order.id ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5" />
          )}
          Validasi {target.length} hasil
        </Button>
        {order.penjamin === "bpjs" ? (
          <TombolKirimPcare order={order} onSelesai={onSelesaiPcare} />
        ) : null}
      </header>
      <div className="space-y-2 p-2">
        <p className="px-1 text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground">
            {target.length} menunggu validasi
          </span>
          {verifikator ? ` · ${verifikator}` : ""}
        </p>
        <TabelHasil items={target} showStatus={false} />
        {lainnya.length ? (
          <div>
            <button
              type="button"
              onClick={() => setTampilLain((v) => !v)}
              aria-expanded={tampilLain}
              className="inline-flex min-h-8 items-center gap-1 rounded px-1 text-[12px] font-semibold text-sky-800 hover:underline"
            >
              <ChevronDown
                className={
                  tampilLain
                    ? "h-3.5 w-3.5 rotate-180 transition-transform"
                    : "h-3.5 w-3.5 transition-transform"
                }
              />
              {tampilLain ? "Sembunyikan" : "Tampilkan"} {lainnya.length} hasil
              lain (sudah divalidasi atau belum diverifikasi)
            </button>
            {tampilLain ? (
              <div className="mt-1 opacity-80">
                <TabelHasil items={lainnya} />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

const SARING = [
  ["semua", "Semua"],
  ["normal", "Semua normal"],
  ["cito", "Cito"],
  ["kritis", "Ada kritis"],
  ["abnormal", "Perlu tinjauan"],
];

function cocokSaring(paket, saring) {
  if (saring === "semua") return true;
  if (saring === "cito") return paket.order.prioritas === "cito";
  const { kritis, abnormal, delta, semuaNormal } = ringkasValidasiOrder(
    paket.items.filter((i) => i.hasil),
  );
  if (saring === "normal") return semuaNormal;
  if (saring === "kritis") return kritis.length > 0;
  return abnormal.length > 0 || kritis.length > 0 || delta.length > 0;
}

function ValidasiPage() {
  const { user } = useAuth();
  const muat = useServerFn(daftarValidasiFn);
  const validasi = useServerFn(validasiHasilFn);
  const validasiMassal = useServerFn(validasiMassalNormalFn);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [proses, setProses] = useState("");
  const [prosesMassal, setProsesMassal] = useState(false);
  const [antrian, setAntrian] = useState([]);
  const [aktif, setAktif] = useState(null);
  const [konfirmasi, setKonfirmasi] = useState(null);
  const [konfirmasiMassal, setKonfirmasiMassal] = useState(false);
  const [pilihMassal, setPilihMassal] = useState(() => new Set());
  const [saring, setSaring] = useState("semua");

  const isi = useCallback(async () => {
    setLoading(true);
    try {
      setData(await muat());
    } catch (err) {
      toast.error(err?.message || "Gagal memuat daftar validasi");
    } finally {
      setLoading(false);
    }
  }, [muat]);

  useEffect(() => {
    isi();
  }, [isi]);

  function mulaiLapor(daftar, order) {
    const q = (daftar || []).map((k) => ({
      order,
      item: {
        test_nama: k.test_nama,
        hasil: { id: k.result_id, nilai_teks: k.nilai, satuan: "" },
      },
    }));
    setAntrian(q);
    setAktif(q[0] || null);
  }

  function lanjut() {
    const sisa = antrian.slice(1);
    setAntrian(sisa);
    setAktif(sisa[0] || null);
  }

  async function lakukan(order) {
    setProses(order.id);
    try {
      const res = await validasi({ data: { order_id: order.id } });
      toast.success(`${order.no_lab}: ${res.jumlah} hasil divalidasi`);
      await isi();
      if (res.kritis?.length) mulaiLapor(res.kritis, order);
    } catch (err) {
      toast.error(err?.message || "Gagal memvalidasi hasil");
    } finally {
      setProses("");
    }
  }

  /** Order yang 100% normal langsung divalidasi 1 klik; yang abnormal/kritis/delta tetap konfirmasi. */
  function tanganiKlikValidasi(paket, semuaNormal) {
    if (semuaNormal) {
      lakukan(paket.order);
      return;
    }
    setKonfirmasi(paket);
  }

  const sip = data?.sip;
  const orders = useMemo(() => data?.orders || [], [data]);
  const normalOrders = useMemo(
    () =>
      orders
        .map((p) => ({
          paket: p,
          ringkas: ringkasValidasiOrder(p.items.filter((i) => i.hasil)),
        }))
        .filter((x) => x.ringkas.semuaNormal),
    [orders],
  );
  const totalHasilNormal = useMemo(
    () => normalOrders.reduce((n, x) => n + x.ringkas.target.length, 0),
    [normalOrders],
  );

  function bukaDialogMassal() {
    setPilihMassal(new Set(normalOrders.map((x) => x.paket.order.id)));
    setKonfirmasiMassal(true);
  }

  function togglePilihMassal(orderId) {
    setPilihMassal((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  }

  async function lakukanMassal() {
    const ids = normalOrders
      .map((x) => x.paket.order.id)
      .filter((id) => pilihMassal.has(id));
    if (!ids.length) return;
    setProsesMassal(true);
    try {
      const res = await validasiMassal({ data: { order_ids: ids } });
      if (res.jumlah_order > 0) {
        toast.success(
          `${res.jumlah_order} order normal (${res.jumlah_hasil} hasil) divalidasi`,
        );
      }
      if (res.dilewati?.length) {
        toast.warning(
          `${res.dilewati.length} order dilewati dan perlu tinjauan manual (${res.dilewati
            .slice(0, 3)
            .map((d) => d.no_lab)
            .join(", ")}${res.dilewati.length > 3 ? ", …" : ""})`,
        );
      }
      setKonfirmasiMassal(false);
      await isi();
    } catch (err) {
      toast.error(err?.message || "Gagal memvalidasi massal");
    } finally {
      setProsesMassal(false);
    }
  }

  const jumlah = useMemo(
    () =>
      Object.fromEntries(
        SARING.map(([v]) => [
          v,
          orders.filter((p) => cocokSaring(p, v)).length,
        ]),
      ),
    [orders],
  );
  const tampil = orders.filter((p) => cocokSaring(p, saring));
  const totalHasil = orders.reduce(
    (n, p) =>
      n + p.items.filter((i) => i.hasil?.status === "diverifikasi").length,
    0,
  );
  const jumlahDipilihMassal = normalOrders.filter((x) =>
    pilihMassal.has(x.paket.order.id),
  ).length;
  const hasilDipilihMassal = normalOrders
    .filter((x) => pilihMassal.has(x.paket.order.id))
    .reduce((n, x) => n + x.ringkas.target.length, 0);

  return (
    <div>
      <PageHeader
        title="Validasi Hasil"
        description={
          orders.length
            ? `${orders.length} order · ${totalHasil} hasil menunggu validasi. Validator wajib punya SIP berlaku.`
            : "Hasil yang sudah diverifikasi dan menunggu validasi. Validator wajib punya SIP berlaku."
        }
        actions={
          sip?.ok ? (
            <StatusBadge tone="green">{`SIP ${sip.no_sip} berlaku`}</StatusBadge>
          ) : null
        }
      />

      {sip && !sip.ok ? (
        <div className="mb-3 flex items-start gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Validasi belum bisa dipakai. {sip.alasan}{" "}
            {canLihatFasilitas(user) ? (
              <Link to="/staff" className="underline underline-offset-2">
                Buka Data Pegawai
              </Link>
            ) : null}
          </span>
        </div>
      ) : null}

      {loading ? (
        <div
          className="space-y-3"
          aria-busy="true"
          aria-label="Memuat daftar validasi"
        >
          <div className="flex flex-wrap gap-1.5">
            <Skeleton className="h-8 w-24 rounded-full" />
            <Skeleton className="h-8 w-32 rounded-full" />
            <Skeleton className="h-8 w-20 rounded-full" />
          </div>
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      ) : !orders.length ? (
        <p className="rounded-xl border border-dashed border-border bg-white px-3 py-8 text-center text-[13px] text-muted-foreground">
          Tidak ada hasil yang menunggu validasi.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="radiogroup"
              aria-label="Saring order"
              className="flex flex-wrap gap-1.5"
            >
              {SARING.map(([v, l]) => (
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
                      : "border-border bg-card text-foreground hover:bg-muted",
                  )}
                >
                  {l}
                  <span
                    className={cn(
                      "tnum rounded-full px-1.5 text-[11px]",
                      saring === v ? "bg-white/20" : "bg-muted",
                    )}
                  >
                    {jumlah[v]}
                  </span>
                </button>
              ))}
            </div>

            {normalOrders.length > 0 ? (
              <Button
                size="sm"
                className="ml-auto h-8 gap-1.5 rounded-lg bg-emerald-700 text-[12px] hover:bg-emerald-800"
                disabled={!sip?.ok || Boolean(proses) || prosesMassal}
                onClick={bukaDialogMassal}
                title={
                  sip?.ok
                    ? "Validasi sekaligus semua order yang 100% hasilnya normal"
                    : sip?.alasan
                }
              >
                {prosesMassal ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCheck className="h-3.5 w-3.5" />
                )}
                Validasi semua normal ({normalOrders.length} order ·{" "}
                {totalHasilNormal} hasil)
              </Button>
            ) : null}
          </div>

          {!tampil.length ? (
            <p className="rounded-xl border border-dashed border-border bg-white px-3 py-6 text-center text-[13px] text-muted-foreground">
              Tidak ada order untuk saringan ini.
            </p>
          ) : null}
          {tampil.map((paket) => (
            <KartuOrder
              key={paket.order.id}
              paket={paket}
              sip={sip}
              proses={proses}
              prosesMassal={prosesMassal}
              onValidasi={tanganiKlikValidasi}
              onSelesaiPcare={isi}
            />
          ))}
        </div>
      )}

      <AlertDialog
        open={!!konfirmasi}
        onOpenChange={(v) => !v && setKonfirmasi(null)}
      >
        <AlertDialogContent>
          {konfirmasi
            ? (() => {
                const { target, kritis, abnormal, delta } =
                  ringkasValidasiOrder(konfirmasi.items.filter((i) => i.hasil));
                const normalCount =
                  target.length -
                  kritis.length -
                  abnormal.length -
                  delta.length;
                return (
                  <>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        Validasi {target.length} hasil {konfirmasi.order.no_lab}
                        ?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        {konfirmasi.order.nama_pasien}. Setelah divalidasi,
                        hasil bisa dicetak dan diserahkan. Perubahan setelahnya
                        lewat koreksi.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="space-y-1.5 text-[12px]">
                      <p>
                        <b>{kritis.length}</b> kritis · <b>{abnormal.length}</b>{" "}
                        abnormal
                        {delta.length ? (
                          <>
                            {" "}
                            · <b>{delta.length}</b> delta &gt;50%
                          </>
                        ) : null}{" "}
                        · <b>{normalCount}</b> normal
                      </p>
                      {kritis.length || abnormal.length || delta.length ? (
                        <ul className="max-h-40 space-y-0.5 overflow-y-auto rounded border border-border p-2">
                          {[...kritis, ...abnormal, ...delta].map((i) => {
                            const adalahDelta = delta.includes(i);
                            const label = i.hasil.is_kritis
                              ? "kritis"
                              : adalahDelta
                                ? "delta >50%"
                                : i.hasil.flag && i.hasil.flag !== "N"
                                  ? i.hasil.flag
                                  : "abnormal";
                            return (
                              <li
                                key={i.id}
                                className={
                                  i.hasil.is_kritis
                                    ? "font-semibold text-red-700"
                                    : ""
                                }
                              >
                                {i.test_nama}: {teksHasil(i.hasil)}{" "}
                                {i.hasil.satuan || ""} ({label})
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                      {kritis.length ? (
                        <p className="text-red-700">
                          Hasil kritis wajib dilaporkan ke klinisi setelah
                          validasi.
                        </p>
                      ) : null}
                    </div>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Batal</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => {
                          const order = konfirmasi.order;
                          setKonfirmasi(null);
                          lakukan(order);
                        }}
                      >
                        Validasi {target.length} hasil
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </>
                );
              })()
            : null}
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={konfirmasiMassal}
        onOpenChange={(v) => {
          if (!prosesMassal) setKonfirmasiMassal(v);
        }}
      >
        <AlertDialogContent className="max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Validasi massal {jumlahDipilihMassal} order normal?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Hanya order dengan <b>seluruh hasil normal</b> (0 kritis, 0
              abnormal/kualitatif positif, 0 perubahan delta &gt;50%) yang
              disertakan. Server juga memeriksa ulang tiap order sebelum
              memvalidasi.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 text-[12px]">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>
                Dipilih:{" "}
                <b className="text-foreground">{jumlahDipilihMassal}</b> dari{" "}
                {normalOrders.length} order ({hasilDipilihMassal} hasil)
              </span>
              <button
                type="button"
                className="font-semibold text-primary hover:underline"
                disabled={prosesMassal}
                onClick={() =>
                  setPilihMassal(
                    jumlahDipilihMassal === normalOrders.length
                      ? new Set()
                      : new Set(normalOrders.map((x) => x.paket.order.id)),
                  )
                }
              >
                {jumlahDipilihMassal === normalOrders.length
                  ? "Batal pilih semua"
                  : "Pilih semua"}
              </button>
            </div>
            <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded border border-border">
              {normalOrders.map(({ paket, ringkas }) => {
                const o = paket.order;
                const checked = pilihMassal.has(o.id);
                return (
                  <li key={o.id}>
                    <label className="flex cursor-pointer items-center gap-2 px-2.5 py-1.5 hover:bg-muted/50">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 accent-emerald-700"
                        checked={checked}
                        disabled={prosesMassal}
                        onChange={() => togglePilihMassal(o.id)}
                      />
                      <span className="tnum font-semibold">{o.no_lab}</span>
                      <span className="min-w-0 flex-1 truncate">
                        {o.nama_pasien}
                      </span>
                      {o.prioritas === "cito" ? (
                        <StatusBadge tone="red">Cito</StatusBadge>
                      ) : null}
                      <span className="tnum text-[11px] text-muted-foreground">
                        {ringkas.target.length} hasil
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={prosesMassal}>Batal</AlertDialogCancel>
            <Button
              size="sm"
              className="gap-1.5 bg-emerald-700 hover:bg-emerald-800"
              disabled={prosesMassal || jumlahDipilihMassal === 0}
              onClick={lakukanMassal}
            >
              {prosesMassal ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              {prosesMassal
                ? "Memvalidasi…"
                : `Validasi ${jumlahDipilihMassal} order (${hasilDipilihMassal} hasil)`}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <LaporKritisDialog
        open={!!aktif}
        onOpenChange={(v) => {
          if (!v) lanjut();
        }}
        item={aktif?.item}
        order={aktif?.order}
        onSaved={isi}
      />
    </div>
  );
}
