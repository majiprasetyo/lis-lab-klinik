import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Send, X } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { TabelAntrianPcare } from "@/components/pcare/TabelAntrianPcare";
import { DialogKirimPcare } from "@/components/pcare/DialogKirimPcare";
import { DialogTandaiManual } from "@/components/pcare/DialogTandaiManual";
import { DialogProgresPcare } from "@/components/pcare/DialogProgresPcare";
import { useAuth } from "@/lib/AuthContext";
import { canKirimPcare } from "@/lib/roles";
import { daftarAntrianPcareFn, kirimOrderPcareFn } from "@/lib/pcare-fns";
import { hariIniJakarta } from "@/lib/format";

export const Route = createFileRoute("/_authed/pcare-antrian")({
  component: AntrianPcarePage,
  validateSearch: (s) => ({
    bulan: s.bulan ? Number(s.bulan) : undefined,
    tahun: s.tahun ? Number(s.tahun) : undefined,
  }),
  head: () => ({ meta: [{ title: "Antrian Bridging PCare · LIS Labkes Purwakarta" }] }),
});

const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const JENIS = [
  { value: "prolanis_prb", label: "Prolanis / PRB" },
  { value: "skrining", label: "Skrining" },
  { value: "semua", label: "Semua layanan" },
];

const STATUS = [
  { value: "all", label: "Semua status" },
  { value: "belum", label: "Belum dikirim" },
  { value: "terkirim", label: "Terkirim" },
  { value: "sebagian", label: "Sebagian" },
  { value: "gagal", label: "Gagal" },
  { value: "manual", label: "Manual" },
];

function AntrianPcarePage() {
  const { user } = useAuth();
  const boleh = canKirimPcare(user);
  const search = Route.useSearch();
  const muatFn = useServerFn(daftarAntrianPcareFn);
  const kirimFn = useServerFn(kirimOrderPcareFn);

  const hariIni = hariIniJakarta();
  const tahunIni = Number(hariIni.slice(0, 4));
  const opsiTahun = useMemo(() => [tahunIni, tahunIni - 1, tahunIni - 2], [tahunIni]);

  const [bulan, setBulan] = useState(() => search.bulan || Number(hariIni.slice(5, 7)));
  const [tahun, setTahun] = useState(() => search.tahun || tahunIni);
  const [jenis, setJenis] = useState("semua");
  const [status, setStatus] = useState("all");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [terpilih, setTerpilih] = useState(new Set());
  const [bulk, setBulk] = useState({ jalan: false, total: 0, selesai: 0 });
  const [dialogKirim, setDialogKirim] = useState(null);
  const [dialogManual, setDialogManual] = useState(null);
  const [dialogProgres, setDialogProgres] = useState(null);
  const batalRef = useRef(false);

  const periode = `${tahun}-${String(bulan).padStart(2, "0")}`;

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      setData(await muatFn({ data: { periode, jenis_layanan: jenis, status } }));
      setTerpilih(new Set());
    } catch (err) {
      toast.error(err?.message || "Gagal memuat antrian PCare.");
    } finally {
      setLoading(false);
    }
  }, [muatFn, periode, jenis, status]);

  useEffect(() => {
    if (boleh) muat();
  }, [boleh, muat]);

  const rows = data?.rows || [];
  const ringkas = data?.ringkasan || {};

  function toggle(id) {
    setTerpilih((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSemua() {
    const bisa = rows.filter((r) => r.tervalidasi).map((r) => r.id);
    const semua = bisa.length > 0 && bisa.every((id) => terpilih.has(id));
    setTerpilih(semua ? new Set() : new Set(bisa));
  }

  async function kirimTerpilih() {
    const daftar = rows.filter((r) => terpilih.has(r.id) && r.tervalidasi);
    if (!daftar.length) {
      toast.error("Pilih minimal satu order yang sudah divalidasi.");
      return;
    }
    batalRef.current = false;
    setBulk({ jalan: true, total: daftar.length, selesai: 0 });
    let gagal = 0;
    for (const r of daftar) {
      if (batalRef.current) break;
      try {
        const res = await kirimFn({ data: { order_id: r.id } });
        if (res?.status === "gagal") gagal += 1;
      } catch {
        gagal += 1;
      }
      setBulk((b) => ({ ...b, selesai: b.selesai + 1 }));
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    const dihentikan = batalRef.current;
    setBulk({ jalan: false, total: 0, selesai: 0 });
    await muat();
    if (dihentikan) toast.message("Pengiriman dihentikan.");
    else if (gagal) toast.error(`${gagal} order gagal dikirim — lihat progres per order.`);
    else toast.success("Pengiriman ke PCare selesai.");
  }

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">Antrian bridging PCare hanya tersedia untuk admin dan kasir.</p>
      </div>
    );
  }

  const kartu = [
    { label: "Order BPJS", nilai: ringkas.total || 0, kelas: "bg-card" },
    { label: "Terkirim", nilai: ringkas.terkirim || 0, kelas: "bg-emerald-50 border-emerald-300" },
    { label: "Sebagian", nilai: ringkas.sebagian || 0, kelas: "bg-yellow-50 border-yellow-300" },
    { label: "Belum dikirim", nilai: ringkas.belum || 0, kelas: "bg-card" },
    { label: "Gagal", nilai: ringkas.gagal || 0, kelas: "bg-red-50 border-red-300" },
    { label: "Manual", nilai: ringkas.manual || 0, kelas: "bg-purple-50 border-purple-300" },
  ];

  const persen = bulk.total ? Math.round((bulk.selesai / bulk.total) * 100) : 0;

  return (
    <div className="space-y-3">
      <PageHeader
        title="Antrian Bridging PCare"
        description="Kirim pelayanan laboratorium BPJS ke PCare setelah hasil divalidasi"
        actions={
          <Button
            size="sm"
            className="h-8 gap-1.5 text-[12px]"
            disabled={bulk.jalan || terpilih.size === 0}
            onClick={kirimTerpilih}
          >
            {bulk.jalan ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Kirim terpilih {terpilih.size ? `(${terpilih.size})` : ""}
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2">
        <Field label="Bulan pelayanan">
          <Select value={bulan} onChange={(e) => setBulan(Number(e.target.value))}>
            {BULAN.map((b, i) => (
              <option key={b} value={i + 1}>
                {b}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tahun">
          <Select value={tahun} onChange={(e) => setTahun(Number(e.target.value))}>
            {opsiTahun.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Jenis layanan">
          <Select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            {JENIS.map((j) => (
              <option key={j.value} value={j.value}>
                {j.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
        <p className="ml-auto pb-2 text-[11px] text-muted-foreground">
          Periode {BULAN[bulan - 1]} {tahun} · dasar tanggal pelayanan (tgl_order)
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {kartu.map((k) => (
          <div key={k.label} className={`rounded-lg border border-border px-3 py-2 ${k.kelas}`}>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{k.label}</p>
            <p className="tnum text-[15px] font-semibold">{k.nilai}</p>
          </div>
        ))}
      </div>

      {bulk.jalan ? (
        <div className="rounded border border-border bg-card p-2">
          <div className="flex items-center gap-2 text-[12px]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>
              Mengirim {bulk.selesai}/{bulk.total} order…
            </span>
            <Button
              size="sm"
              variant="outline"
              className="ml-auto h-7 px-2 text-[11px]"
              onClick={() => {
                batalRef.current = true;
              }}
            >
              <X className="h-3 w-3" /> Hentikan
            </Button>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${persen}%` }} />
          </div>
        </div>
      ) : null}

      <TabelAntrianPcare
        rows={rows}
        terpilih={terpilih}
        onToggle={toggle}
        onToggleAll={toggleSemua}
        onKirim={(r) => setDialogKirim(r)}
        onManual={(r) => setDialogManual(r)}
        onProgres={(r) => setDialogProgres(r)}
        loading={loading}
        mengirim={bulk.jalan}
      />

      <DialogKirimPcare
        orderId={dialogKirim?.id}
        open={!!dialogKirim}
        onOpenChange={(o) => !o && setDialogKirim(null)}
        onSelesai={muat}
      />

      <DialogTandaiManual
        order={dialogManual}
        open={!!dialogManual}
        onOpenChange={(o) => !o && setDialogManual(null)}
        onSaved={muat}
      />

      <DialogProgresPcare
        order={dialogProgres}
        open={!!dialogProgres}
        onOpenChange={(o) => !o && setDialogProgres(null)}
      />
    </div>
  );
}