import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, RotateCcw, Send } from "lucide-react";
import { Field } from "@/components/common/Field";
import QuickTextInput from "@/components/quicktext/QuickTextInput";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { DiagnosisIcdFields } from "@/components/order/DiagnosisIcdFields";
import { ChipDiagnosisCepat } from "@/components/order/ChipDiagnosisCepat";
import { TestPicker } from "@/components/pendaftaran/TestPicker";
import { labelTujuanSurat, paketSurat, suratTanpaTes } from "@/lib/tujuan-surat";
import { PaketPicker } from "@/components/pendaftaran/PaketPicker";
import { kunjunganPasienFn, simpanKonsulFn } from "@/lib/server-fns";
import { formatTanggal } from "@/lib/format";

/**
 * Formulir konsultasi dokter: anamnesis, keterangan klinis/diagnosis, lalu
 * pemilihan pemeriksaan/paket. Item yang sudah ada tidak dapat dihapus.
 */
export function FormKonsul({ order, itemsLama = [], tests = [], paket = [], onSelesai }) {
  const simpanKonsul = useServerFn(simpanKonsulFn);
  const [form, setForm] = useState({
    anamnesis: order.anamnesis || "",
    diagnosis_klinis: order.diagnosis_klinis || "",
    diagnosis_icd10_kode: order.diagnosis_icd10_kode || "",
    diagnosis_icd10_display: order.diagnosis_icd10_display || "",
  });
  const [selected, setSelected] = useState({});
  // Pasien juga meminta surat: paketnya dicentang dari awal, dokter tetap boleh melepas.
  const [paketDipilih, setPaketDipilih] = useState(() => {
    const peta = new Map(tests.map((t) => [t.kode, t]));
    const lama = itemsLama.map((i) => peta.get(i.test_kode)).filter(Boolean);
    return Object.fromEntries(
      suratTanpaTes(order.tujuan_surat, lama)
        .map((j) => paketSurat(j, paket, peta))
        .filter(Boolean)
        .map((p) => [p.kode || p.id, p])
    );
  });
  const [saving, setSaving] = useState(false);
  const muatKunjungan = useServerFn(kunjunganPasienFn);
  const [kunjungan, setKunjungan] = useState([]);

  // Kunjungan sebelumnya (pasien kontrol rutin): pemeriksaannya bisa diulang 1 klik.
  useEffect(() => {
    if (!order.patient_id) return;
    let batal = false;
    muatKunjungan({ data: { patient_id: order.patient_id } })
      .then((rows) => {
        if (!batal) {
          setKunjungan((rows || []).filter((k) => k.id !== order.id && k.kode_tes?.length));
        }
      })
      .catch(() => {});
    return () => {
      batal = true;
    };
  }, [muatKunjungan, order.patient_id, order.id]);

  const kodeLama = useMemo(() => new Set(itemsLama.map((i) => i.test_kode)), [itemsLama]);
  const petaTest = useMemo(() => new Map(tests.map((t) => [t.kode, t])), [tests]);

  const dariPaket = useMemo(() => {
    const map = new Map();
    Object.values(paketDipilih).forEach((p) => {
      (Array.isArray(p.test_kode) ? p.test_kode : []).forEach((kode) => {
        if (!petaTest.has(kode)) return;
        if (!map.has(kode)) map.set(kode, []);
        map.get(kode).push(p.nama);
      });
    });
    return map;
  }, [paketDipilih, petaTest]);

  /** Kode tes → paket asal, dipakai kasir agar memakai tarif paket. */
  const paketPerKode = useMemo(() => {
    const map = new Map();
    Object.values(paketDipilih).forEach((p) => {
      (Array.isArray(p.test_kode) ? p.test_kode : []).forEach((kode) => {
        if (!petaTest.has(kode) || map.has(kode)) return;
        map.set(kode, p);
      });
    });
    return map;
  }, [paketDipilih, petaTest]);

  const tes = useMemo(() => {
    const map = new Map();
    [...dariPaket.keys()].forEach((kode) => {
      const t = petaTest.get(kode);
      if (t) map.set(kode, t);
    });
    Object.values(selected).forEach((t) => {
      if (!map.has(t.kode)) map.set(t.kode, t);
    });
    return [...map.values()];
  }, [dariPaket, petaTest, selected]);

  const baru = tes.filter((t) => !kodeLama.has(t.kode));

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function toggleTest(t) {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[t.kode]) delete next[t.kode];
      else next[t.kode] = t;
      return next;
    });
  }

  function togglePaket(p) {
    const kunci = p.kode || p.id;
    setPaketDipilih((prev) => {
      const next = { ...prev };
      if (next[kunci]) delete next[kunci];
      else next[kunci] = p;
      return next;
    });
  }

  /** Centang lagi paket & pemeriksaan satuan dari kunjungan sebelumnya. */
  function ulangi(k) {
    const petaPaket = new Map(paket.map((p) => [p.kode || p.id, p]));
    const tambahPaket = {};
    const tambahTes = {};
    const hilang = [];
    (k.paket || []).forEach((pk) => {
      const p = petaPaket.get(pk.kode);
      if (!p || p.aktif === false) hilang.push(pk.nama);
      else tambahPaket[pk.kode] = p;
    });
    (k.satuan || []).forEach((it) => {
      const t = petaTest.get(it.kode);
      if (!t || t.aktif === false) hilang.push(it.nama);
      else tambahTes[it.kode] = t;
    });
    setPaketDipilih((prev) => ({ ...prev, ...tambahPaket }));
    setSelected((prev) => ({ ...prev, ...tambahTes }));
    const n = Object.keys(tambahPaket).length + Object.keys(tambahTes).length;
    if (n) toast.success(`Pemeriksaan kunjungan ${formatTanggal(k.tanggal)} dicentang lagi`);
    if (hilang.length) toast.warning(`Tidak tersedia lagi: ${hilang.join(", ")}`);
  }

  async function kirim() {
    if (!form.diagnosis_klinis.trim()) {
      toast.error("Keterangan klinis/diagnosis wajib diisi");
      return;
    }
    if (!itemsLama.length && !baru.length) {
      toast.error("Pilih minimal satu pemeriksaan");
      return;
    }
    setSaving(true);
    try {
      const res = await simpanKonsul({
        data: {
          order_id: order.id,
          anamnesis: form.anamnesis,
          diagnosis_klinis: form.diagnosis_klinis,
          diagnosis_icd10_kode: form.diagnosis_icd10_kode.trim(),
          diagnosis_icd10_display: form.diagnosis_icd10_display.trim(),
          items: baru.map((t) => ({
            test_kode: t.kode,
            test_nama: t.nama,
            paket_kode: paketPerKode.get(t.kode)?.kode || "",
            paket_id: paketPerKode.get(t.kode)?.id || "",
            paket_nama: paketPerKode.get(t.kode)?.nama || "",
            bagian: t.bagian || "",
            jenis_spesimen: t.jenis_spesimen || "",
          })),
        },
      });
      toast.success(`Konsultasi ${res.no_lab} dikirim ke pendaftaran · ${res.total} pemeriksaan`);
      onSelesai?.();
    } catch (err) {
      toast.error(err?.message || "Gagal mengirim konsultasi");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      {order.tujuan_surat?.length ? (
        <p className="rounded border border-sky-200 bg-sky-50 px-2.5 py-2 text-[12px] text-sky-900">
          Pasien juga meminta <b>{labelTujuanSurat(order.tujuan_surat)}</b>
          {order.keperluan_surat ? ` untuk ${order.keperluan_surat}` : ""}. Paketnya sudah
          dicentang di bawah.
        </p>
      ) : null}
      <Field label="Anamnesis singkat" hint="Keluhan utama, riwayat singkat, pemeriksaan fisik">
        <QuickTextTextarea
          kunci="konsul.anamnesis"
          rows={3}
          value={form.anamnesis}
          onChange={(v) => set("anamnesis", v)}
          placeholder="Contoh: Demam 3 hari, nyeri ulu hati, tidak ada riwayat hipertensi"
        />
      </Field>

      <Field label="Keterangan klinis / diagnosis" required>
        <QuickTextInput
          kunci="konsul.diagnosis_klinis"
          value={form.diagnosis_klinis}
          onChange={(v) => set("diagnosis_klinis", v)}
          placeholder="Contoh: Demam tifoid, anemia"
        />
      </Field>
      <div className="-mt-1.5">
        <ChipDiagnosisCepat form={form} set={set} />
      </div>

      <div className="rounded border border-dashed border-border bg-muted/30 p-3">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Diagnosis ICD-10 · wajib untuk SATUSEHAT
        </p>
        <DiagnosisIcdFields nilai={form} onUbah={set} />
      </div>

      {itemsLama.length ? (
        <div className="rounded border border-border bg-card px-3 py-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            Pemeriksaan sudah ada · {itemsLama.length} (tidak dapat dihapus)
          </p>
          <ul className="mt-1 space-y-0.5 text-[12px]">
            {itemsLama.map((i) => (
              <li key={i.id} className="flex items-center gap-2">
                <StatusBadge tone="gray">Tetap</StatusBadge>
                <span className="min-w-0 flex-1 truncate">{i.test_nama}</span>
                <span className="tnum shrink-0 text-[11px] text-muted-foreground">
                  {i.test_kode}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {kunjungan.length ? (
        <div className="rounded border border-sky-200 bg-sky-50/60 px-3 py-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-sky-800">
            Kunjungan sebelumnya
          </p>
          <ul className="mt-1 space-y-1">
            {kunjungan.map((k) => (
              <li key={k.id} className="flex items-start gap-2 text-[12px]">
                <div className="min-w-0 flex-1">
                  <span className="tnum font-semibold">{formatTanggal(k.tanggal)}</span>
                  <span className="tnum text-muted-foreground"> · {k.no_lab}</span>
                  <span className="block truncate text-muted-foreground" title={k.tes.join(", ")}>
                    {k.tes.join(", ")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => ulangi(k)}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-sky-300 bg-white px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Ulangi pemeriksaan
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div>
        <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Paket pemeriksaan
        </p>
        <PaketPicker paket={paket} loading={false} selected={paketDipilih} onToggle={togglePaket} />
      </div>

      <div>
        <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Pemeriksaan satuan · {baru.length} dipilih
        </p>
        <TestPicker
          tests={tests}
          loading={false}
          selected={selected}
          dariPaket={dariPaket}
          onToggle={toggleTest}
        />
      </div>

      <Button className="w-full" size="sm" disabled={saving} onClick={kirim}>
        {saving ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Send className="h-3.5 w-3.5" />
        )}
        Validasi &amp; kirim ke pendaftaran
      </Button>
    </div>
  );
}
