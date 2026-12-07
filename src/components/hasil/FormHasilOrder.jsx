import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCheck, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { BarisInput } from "@/components/hasil/BarisInput";
import { canInputHasil } from "@/lib/roles";
import { diLuarLinearitas, metaHasilStatus } from "@/lib/hasil";
import { formatTanggalWaktu } from "@/lib/format";
import { usiaTeks } from "@/lib/waktu";
import { daftarAktif } from "@/lib/lab-api";
import {
  muatHasilKerjaFn,
  pilihanReagenFn,
  simpanHasilFn,
  verifikasiHasilFn,
} from "@/lib/server-fns";

export function FormHasilOrder({ orderId, onChanged }) {
  const muat = useServerFn(muatHasilKerjaFn);
  const simpan = useServerFn(simpanHasilFn);
  const verifikasi = useServerFn(verifikasiHasilFn);

  const [data, setData] = useState(null);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [memverifikasi, setMemverifikasi] = useState(false);
  const [alatList, setAlatList] = useState([]);
  const [reagenList, setReagenList] = useState([]);
  const ambilReagen = useServerFn(pilihanReagenFn);

  useEffect(() => {
    daftarAktif("Instrument", { status: "aktif" }, { sort: "nama_alat", limit: 500 })
      .then(setAlatList)
      .catch(() => setAlatList([]));
    ambilReagen()
      .then(setReagenList)
      .catch(() => setReagenList([]));
  }, [ambilReagen]);

  const isi = useCallback(async () => {
    setLoading(true);
    try {
      const res = await muat({ data: { order_id: orderId } });
      setData(res);
      const awal = {};
      (res.items || []).forEach((it) => {
        awal[it.id] = {
          angka: it.hasil?.nilai_angka ?? "",
          teks: it.hasil?.nilai_teks ?? "",
          catatan: it.hasil?.catatan ?? "",
          alat: it.hasil?.alat ?? it.test?.alat ?? "",
          lot_reagen: it.hasil?.lot_reagen ?? "",
        };
      });
      setForm(awal);
      setErrors({});
    } catch (err) {
      toast.error(err?.message || "Gagal memuat hasil");
    } finally {
      setLoading(false);
    }
  }, [muat, orderId]);

  useEffect(() => {
    isi();
  }, [isi]);

  const bolehInput = canInputHasil(data?.me);

  const bisaUbah = useCallback(
    (it) => bolehInput && (!it.hasil || it.hasil.status === "diperiksa"),
    [bolehInput]
  );

  const ringkas = useMemo(() => {
    const items = data?.items || [];
    return {
      total: items.length,
      belum: items.filter((i) => !i.hasil).length,
      diperiksa: items.filter((i) => i.hasil?.status === "diperiksa").length,
      diverifikasi: items.filter((i) => i.hasil?.status === "diverifikasi").length,
      divalidasi: items.filter((i) => i.hasil?.status === "divalidasi").length,
    };
  }, [data]);

  const bisaVerifikasi =
    bolehInput &&
    ringkas.total > 0 &&
    ringkas.belum === 0 &&
    ringkas.diperiksa > 0;

  function ubah(id, patch) {
    setForm((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), ...patch } }));
  }

  async function simpanSemua() {
    const kirim = [];
    const galat = {};
    for (const it of data?.items || []) {
      if (!bisaUbah(it)) continue;
      const v = form[it.id] || {};
      const kualitatif = it.test?.tipe_hasil === "kualitatif";
      const adaNilai = kualitatif
        ? String(v.teks || "").trim()
        : String(v.angka ?? "").trim();
      if (!adaNilai) continue;
      if (
        !kualitatif &&
        diLuarLinearitas(it.test, v.angka) &&
        !String(v.catatan || "").trim()
      ) {
        galat[it.id] = "Di luar batas linearitas — isi catatan (mis. pengenceran).";
        continue;
      }
      kirim.push({
        order_item_id: it.id,
        nilai_angka: kualitatif ? null : v.angka,
        nilai_teks: kualitatif ? v.teks : "",
        catatan: v.catatan || "",
        alat: v.alat || "",
        lot_reagen: v.lot_reagen || "",
      });
    }

    setErrors(galat);
    if (Object.keys(galat).length) {
      toast.error("Periksa kembali nilai yang ditandai.");
      return;
    }
    if (!kirim.length) {
      toast.error("Belum ada nilai hasil yang diisi.");
      return;
    }

    setSaving(true);
    try {
      await simpan({ data: { order_id: orderId, hasil: kirim } });
      toast.success(`${kirim.length} hasil disimpan · status diperiksa`);
      await isi();
      onChanged?.();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan hasil");
    } finally {
      setSaving(false);
    }
  }

  async function lakukanVerifikasi() {
    setMemverifikasi(true);
    try {
      const res = await verifikasi({ data: { order_id: orderId } });
      toast.success(`${res.jumlah} hasil diverifikasi`);
      await isi();
      onChanged?.();
    } catch (err) {
      toast.error(err?.message || "Gagal memverifikasi hasil");
    } finally {
      setMemverifikasi(false);
    }
  }

  if (loading) {
    return <p className="text-[13px] text-muted-foreground">Memuat hasil pemeriksaan…</p>;
  }
  if (!data) {
    return (
      <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
        Order tidak ditemukan.
      </p>
    );
  }

  const order = data.order;

  return (
    <div className="space-y-3">
      <div className="rounded border border-border bg-card px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="tnum text-[13px] font-bold">{order.no_lab}</p>
          {order.prioritas === "cito" ? <StatusBadge tone="red">Cito</StatusBadge> : null}
          <p className="text-[13px] font-semibold">{order.nama_pasien}</p>
          <span className="text-[11px] text-muted-foreground">
            {order.no_rm} · {order.jenis_kelamin === "P" ? "Perempuan" : "Laki-laki"} ·{" "}
            {usiaTeks(order.tgl_lahir)}
          </span>
          <span className="ml-auto text-[11px] text-muted-foreground">
            {formatTanggalWaktu(order.tgl_permintaan)}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-muted-foreground">
          <span>Diagnosis: {order.diagnosis_klinis || "—"}</span>
          <span>
            Pengirim: {order.pengirim_nama || "—"}
            {order.pengirim_telp ? ` · ${order.pengirim_telp}` : ""}
          </span>
          <span>Ruang: {order.asal_ruang || "—"}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span className="font-semibold text-foreground">{ringkas.total} pemeriksaan</span>
        <span>· belum diisi {ringkas.belum}</span>
        <span>· diperiksa {ringkas.diperiksa}</span>
        <span>· diverifikasi {ringkas.diverifikasi}</span>
        <span>· divalidasi {ringkas.divalidasi}</span>
      </div>

      {!bolehInput ? (
        <p className="rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[12px] font-semibold text-yellow-800">
          Hanya analis yang dapat mengisi atau mengubah hasil pemeriksaan.
        </p>
      ) : null}

      <div className="overflow-x-auto rounded border border-border">
        <table className="w-full text-[12px]">
          <thead>
            <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-2.5 py-1.5 font-semibold">Pemeriksaan</th>
              <th className="px-2.5 py-1.5 font-semibold">Hasil</th>
              <th className="px-2.5 py-1.5 font-semibold">Rujukan</th>
              <th className="px-2.5 py-1.5 font-semibold">Sebelumnya</th>
              <th className="px-2.5 py-1.5 font-semibold">Catatan / Alat / Lot</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((it) => {
              const ubahBoleh = bisaUbah(it);
              const status = it.hasil ? metaHasilStatus(it.hasil.status) : null;
              return (
                <BarisInput
                  key={it.id}
                  item={it}
                  nilai={form[it.id] || {}}
                  onChange={(patch) => ubah(it.id, patch)}
                  disabled={!ubahBoleh}
                  error={errors[it.id]}
                  status={status}
                  instruments={alatList}
                  reagen={reagenList}
                />
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {bolehInput ? (
          <Button
            size="sm"
            className="h-8 gap-1.5 text-[12px]"
            disabled={saving}
            onClick={simpanSemua}
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Simpan hasil
          </Button>
        ) : null}

        {bolehInput ? (
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-[12px]"
            disabled={!bisaVerifikasi || memverifikasi}
            onClick={lakukanVerifikasi}
            title={
              bisaVerifikasi
                ? "Verifikasi seluruh hasil order ini"
                : "Semua pemeriksaan harus memiliki hasil sebelum verifikasi"
            }
          >
            {memverifikasi ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCheck className="h-3.5 w-3.5" />
            )}
            Verifikasi semua
          </Button>
        ) : null}

        <p className="text-[11px] text-muted-foreground">
          Hasil tersimpan berstatus diperiksa; verifikasi mencatat verifikator, validasi dilakukan
          validator dengan SIP berlaku.
        </p>
      </div>
    </div>
  );
}