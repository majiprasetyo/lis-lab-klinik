import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  CheckCheck,
  Loader2,
  Save,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/common/StatusBadge";
import { BarisInput } from "@/components/hasil/BarisInput";
import { canInputHasil } from "@/lib/roles";
import {
  deltaPersen,
  deltaSignifikan,
  diLuarLinearitas,
  hitungFlag,
  isKritisFlag,
  metaHasilStatus,
} from "@/lib/hasil";
import { autoLanjutHasilAktif, setAutoLanjutHasil } from "@/lib/worklist";
import { formatTanggalWaktu } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usiaTeks } from "@/lib/waktu";
import { daftarAktif } from "@/lib/lab-api";
import {
  muatHasilKerjaFn,
  pilihanReagenFn,
  simpanHasilFn,
  statusQcFn,
  verifikasiHasilFn,
} from "@/lib/server-fns";

const SEMUA = "semua";
const bagianItem = (it) => it.bagian || "Lain-lain";

/** Sudah ada nilainya di form (termasuk nilai bawaan & hasil tersimpan). */
function sudahTerisi(it, v = {}) {
  const nilai = it.test?.tipe_hasil === "kualitatif" ? v.teks : v.angka;
  return String(nilai ?? "").trim() !== "";
}

export function FormHasilOrder({
  orderId,
  onChanged,
  berikutnya = null,
  sisaAntrean = 0,
  onLanjutBerikutnya,
}) {
  const muat = useServerFn(muatHasilKerjaFn);
  const simpan = useServerFn(simpanHasilFn);
  const verifikasi = useServerFn(verifikasiHasilFn);
  const cekQc = useServerFn(statusQcFn);

  const [data, setData] = useState(null);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [memverifikasi, setMemverifikasi] = useState(false);
  // Peringatan cek otomatis sebelum verifikasi: null = dialog tertutup.
  const [peringatan, setPeringatan] = useState(null);
  const [autoLanjut, setAutoLanjut] = useState(true);
  const [alatList, setAlatList] = useState([]);
  const [reagenList, setReagenList] = useState([]);
  const ambilReagen = useServerFn(pilihanReagenFn);

  useEffect(() => {
    setAutoLanjut(autoLanjutHasilAktif());
  }, []);

  useEffect(() => {
    setPeringatan(null);
  }, [orderId]);

  useEffect(() => {
    daftarAktif(
      "Instrument",
      { status: "aktif" },
      { sort: "nama_alat", limit: 500 },
    )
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
          // Belum ada hasil: nilai bawaan master (mis. "Normal" untuk pemeriksaan fisik).
          teks: it.hasil
            ? (it.hasil.nilai_teks ?? "")
            : it.test?.nilai_bawaan || "",
          catatan: it.hasil?.catatan ?? "",
          alat: it.hasil?.alat ?? it.test?.alat ?? "",
          // Belum ada hasil: pakai lot terakhir tes ini (analis ganti bila kit/lot baru).
          lot_reagen: it.hasil
            ? it.hasil.lot_reagen || ""
            : it.lot_terakhir || "",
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

  // Tes tanpa lot terakhir & hanya satu lot reagen aktif → lot itu langsung terpilih.
  useEffect(() => {
    if (!data?.items?.length || !reagenList.length) return;
    setForm((prev) => {
      let ubahan = null;
      for (const it of data.items) {
        if (it.hasil || prev[it.id]?.lot_reagen) continue;
        const cocok = reagenList.filter(
          (r) =>
            Array.isArray(r.test_kode) && r.test_kode.includes(it.test?.kode),
        );
        if (cocok.length !== 1) continue;
        ubahan = ubahan || { ...prev };
        ubahan[it.id] = { ...(prev[it.id] || {}), lot_reagen: cocok[0].no_lot };
      }
      return ubahan || prev;
    });
  }, [data, reagenList]);

  const bolehInput = canInputHasil(data?.me);

  const bisaUbah = useCallback(
    (it) => bolehInput && (!it.hasil || it.hasil.status === "diperiksa"),
    [bolehInput],
  );

  const ringkas = useMemo(() => {
    const items = data?.items || [];
    return {
      total: items.length,
      belum: items.filter((i) => !i.hasil).length,
      diperiksa: items.filter((i) => i.hasil?.status === "diperiksa").length,
      diverifikasi: items.filter((i) => i.hasil?.status === "diverifikasi")
        .length,
      divalidasi: items.filter((i) => i.hasil?.status === "divalidasi").length,
    };
  }, [data]);

  // Hitung sorotan klinis real-time saat analis mengetik agar nilai keluar rujukan langsung terlihat.
  const sorotan = useMemo(() => {
    let kritis = 0;
    let abnormal = 0;
    let delta = 0;
    for (const it of data?.items || []) {
      const v = form[it.id] || {};
      const kualitatif = it.test?.tipe_hasil === "kualitatif";
      const kosong = kualitatif
        ? !String(v.teks ?? "").trim()
        : v.angka === null || v.angka === undefined || v.angka === "";
      if (kosong) continue;
      const flag =
        it.hasil?.status === "divalidasi"
          ? it.hasil.flag
          : hitungFlag({
              test: it.test,
              angka: v.angka,
              teks: v.teks,
              rujukan: it.rujukan,
              kritis: it.kritis,
            }).flag;
      if (isKritisFlag(flag)) kritis += 1;
      else if (flag === "H" || flag === "L") abnormal += 1;
      if (
        !kualitatif &&
        it.sebelumnya &&
        deltaSignifikan(deltaPersen(it.sebelumnya.nilai_angka, v.angka))
      ) {
        delta += 1;
      }
    }
    return { kritis, abnormal, delta };
  }, [data, form]);

  // Tab per bagian (Hematologi, Urinalisis, …). Isian semua tab tetap satu form: menyimpan &
  // memverifikasi mencakup seluruh order, bukan hanya tab yang tampil.
  const [tab, setTab] = useState("");
  const [tabDibuka, setTabDibuka] = useState(() => new Set());
  const daftarTab = useMemo(() => {
    const peta = new Map();
    for (const it of data?.items || []) {
      const b = bagianItem(it);
      const t = peta.get(b) || { nama: b, total: 0, terisi: 0, kritis: false, galat: false };
      const v = form[it.id] || {};
      t.total += 1;
      if (sudahTerisi(it, v)) {
        t.terisi += 1;
        const flag =
          it.hasil?.status === "divalidasi"
            ? it.hasil.flag
            : hitungFlag({
                test: it.test,
                angka: v.angka,
                teks: v.teks,
                rujukan: it.rujukan,
                kritis: it.kritis,
              }).flag;
        if (isKritisFlag(flag)) t.kritis = true;
      }
      if (errors[it.id]) t.galat = true;
      peta.set(b, t);
    }
    return [...peta.values()];
  }, [data, form, errors]);
  const pakaiTab = daftarTab.length > 1;
  const tabAktif =
    tab === SEMUA || daftarTab.some((t) => t.nama === tab) ? tab : daftarTab[0]?.nama;
  const itemTampil = (data?.items || []).filter(
    (it) => !pakaiTab || tabAktif === SEMUA || bagianItem(it) === tabAktif,
  );

  const fokusSetelahTab = useRef(false);
  const bukaTab = useCallback((nama, { fokus = false } = {}) => {
    fokusSetelahTab.current = fokus;
    setTab(nama);
    setTabDibuka((s) => new Set(s).add(nama));
  }, []);

  const tbodyRef = useRef(null);
  const wadahRef = useRef(null);
  const tabRef = useRef(null);
  useEffect(() => {
    wadahRef.current?.scrollTo({ top: 0 });
    tabRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (!fokusSetelahTab.current) return;
    fokusSetelahTab.current = false;
    const el = tbodyRef.current?.querySelector(
      '[data-hasil-nilai="1"]:not(:disabled)',
    );
    el?.focus();
    if (el?.tagName === "INPUT") el.select?.();
  }, [tab]);

  /** Enter di baris terakhir sebuah tab melanjutkan ke tab berikutnya. */
  const tabBerikut =
    pakaiTab && tabAktif !== SEMUA
      ? daftarTab[daftarTab.findIndex((t) => t.nama === tabAktif) + 1]?.nama
      : undefined;
  const tabBerikutRef = useRef();
  tabBerikutRef.current = tabBerikut;
  const fokusOrderRef = useRef("");

  const pindahBaris = useCallback((elSekarang, arah) => {
    const root = tbodyRef.current;
    if (!root) return;
    const daftar = Array.from(
      root.querySelectorAll('[data-hasil-nilai="1"]:not(:disabled)'),
    );
    const idx = daftar.indexOf(elSekarang);
    if (idx < 0) return;
    const target = daftar[idx + arah];
    if (!target) {
      if (arah > 0 && tabBerikutRef.current) {
        bukaTab(tabBerikutRef.current, { fokus: true });
      }
      return;
    }
    target.focus();
    if (target.tagName === "INPUT") target.select?.();
    target.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [bukaTab]);

  // Order baru: buka tab pertama yang masih punya isian kosong. Setelah simpan, tab tetap.
  const tabOrderRef = useRef("");
  useEffect(() => {
    if (loading || !data?.items?.length || tabOrderRef.current === orderId) return;
    tabOrderRef.current = orderId;
    const kosong = data.items.find((it) => !it.hasil && !it.test?.nilai_bawaan);
    const nama = bagianItem(kosong || data.items[0]);
    setTab(nama);
    setTabDibuka(new Set([nama]));
  }, [loading, data, orderId]);

  // Fokus otomatis ke kotak nilai kosong pertama saat order baru selesai dimuat.
  useEffect(() => {
    if (loading || !data?.items?.length || !bolehInput) return;
    if (fokusOrderRef.current === orderId) return;
    fokusOrderRef.current = orderId;
    const frame = requestAnimationFrame(() => {
      const root = tbodyRef.current;
      if (!root) return;
      const daftar = Array.from(
        root.querySelectorAll('[data-hasil-nilai="1"]:not(:disabled)'),
      );
      if (!daftar.length) return;
      const pertama =
        daftar.find((el) => !String(el.value || "").trim()) || daftar[0];
      pertama.focus();
      if (pertama.tagName === "INPUT") pertama.select?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [loading, data, bolehInput, orderId]);

  function ubah(id, patch) {
    setForm((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), ...patch } }));
  }

  /** Baris yang nilainya diisi & boleh diubah → payload simpan, plus galat linearitas. */
  function kumpulkan() {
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
        galat[it.id] =
          "Di luar batas linearitas. Isi catatan, mis. pengenceran.";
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

    return { kirim, galat };
  }

  // Hasil yang akan ikut diverifikasi: yang sudah tersimpan (diperiksa) + yang baru diisi.
  const { kirim: kirimSekarang } = data ? kumpulkan() : { kirim: [] };
  // Semua hasil sudah diverifikasi/divalidasi: tidak ada yang bisa disimpan lagi
  const adaYangBisaDiubah = (data?.items || []).some((it) => bisaUbah(it));
  const bisaVerifikasi =
    bolehInput && (ringkas.diperiksa > 0 || kirimSekarang.length > 0);

  /** Isian bermasalah bisa berada di tab lain: tampilkan tabnya. */
  function bukaTabGalat(galat) {
    if (itemTampil.some((it) => galat[it.id])) return;
    const it = data.items.find((i) => galat[i.id]);
    if (it) bukaTab(bagianItem(it));
  }

  async function simpanSemua() {
    const { kirim, galat } = kumpulkan();
    setErrors(galat);
    if (Object.keys(galat).length) {
      toast.error("Periksa kembali nilai yang ditandai.");
      bukaTabGalat(galat);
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

  /**
   * Cek otomatis sebelum verifikasi: nilai kritis, delta check (>50% dari hasil sebelumnya),
   * di luar linearitas (dengan catatan), dan QC hari ini untuk tes numerik.
   */
  async function cekOtomatis(kirim) {
    const baru = new Map(kirim.map((k) => [k.order_item_id, k]));
    const target = (data?.items || []).filter(
      (it) => baru.has(it.id) || it.hasil?.status === "diperiksa",
    );
    const daftar = [];
    // Hasil di tab yang belum pernah dibuka ikut terverifikasi: jangan sampai tanpa dilihat.
    if (pakaiTab && !tabDibuka.has(SEMUA)) {
      for (const { nama } of daftarTab) {
        if (tabDibuka.has(nama)) continue;
        const n = target.filter((it) => bagianItem(it) === nama).length;
        if (n) {
          daftar.push({
            jenis: "Belum dilihat",
            teks: `Tab ${nama} belum dibuka, padahal ${n} hasilnya ikut diverifikasi.`,
          });
        }
      }
    }
    for (const it of target) {
      const k = baru.get(it.id);
      const angka = k ? k.nilai_angka : it.hasil?.nilai_angka;
      const teks = k ? k.nilai_teks : it.hasil?.nilai_teks;
      const kualitatif = it.test?.tipe_hasil === "kualitatif";
      const nama = it.test_nama || it.test?.nama || it.test_kode;
      const { isKritis } = hitungFlag({
        test: it.test,
        angka,
        teks,
        rujukan: it.rujukan,
        kritis: it.kritis,
      });
      if (isKritis) {
        daftar.push({
          jenis: "Nilai kritis",
          teks: `${nama}: ${kualitatif ? teks : angka}. Laporkan ke klinisi setelah validasi.`,
          merah: true,
        });
      }
      if (!kualitatif && it.sebelumnya) {
        const persen = deltaPersen(it.sebelumnya.nilai_angka, angka);
        if (deltaSignifikan(persen)) {
          daftar.push({
            jenis: "Delta check",
            teks: `${nama}: ${angka} vs sebelumnya ${it.sebelumnya.nilai_angka} (${
              persen > 0 ? "+" : ""
            }${Math.round(persen)}%). Pastikan identitas & spesimen benar.`,
          });
        }
      }
      if (!kualitatif && diLuarLinearitas(it.test, angka)) {
        daftar.push({
          jenis: "Linearitas",
          teks: `${nama}: ${angka} di luar batas linearitas alat. Pastikan pengenceran tercatat.`,
        });
      }
    }

    const numerik = target.filter((it) => it.test?.tipe_hasil !== "kualitatif");
    if (numerik.length) {
      try {
        const qc = await cekQc({
          data: { kodes: numerik.map((it) => it.test_kode) },
        });
        const sudah = new Set();
        for (const it of numerik) {
          const st = qc?.[it.test_kode];
          if (!st || st === "diterima" || sudah.has(it.test_kode)) continue;
          sudah.add(it.test_kode);
          daftar.push({
            jenis: "QC",
            teks: `${it.test_nama || it.test_kode}: ${
              st === "ditolak"
                ? "QC hari ini ditolak"
                : "belum ada QC diterima hari ini"
            }.`,
            merah: st === "ditolak",
          });
        }
      } catch {
        daftar.push({
          jenis: "QC",
          teks: "Status QC hari ini tidak dapat diperiksa.",
        });
      }
    }
    return daftar;
  }

  /** Tombol "Simpan & verifikasi": validasi isian → cek otomatis → (konfirmasi) → jalankan. */
  async function mulaiVerifikasi() {
    const { kirim, galat } = kumpulkan();
    setErrors(galat);
    if (Object.keys(galat).length) {
      toast.error("Periksa kembali nilai yang ditandai.");
      bukaTabGalat(galat);
      return;
    }
    setMemverifikasi(true);
    try {
      const daftar = await cekOtomatis(kirim);
      if (daftar.length) {
        setPeringatan({ daftar, kirim });
        return;
      }
      await jalankanVerifikasi(kirim);
    } finally {
      setMemverifikasi(false);
    }
  }

  async function jalankanVerifikasi(kirim) {
    setMemverifikasi(true);
    let tersimpan = false;
    let berhasil = false;
    try {
      if (kirim.length) {
        await simpan({ data: { order_id: orderId, hasil: kirim } });
        tersimpan = true;
      }
      const res = await verifikasi({ data: { order_id: orderId } });
      berhasil = true;
      const sisa =
        ringkas.belum -
        kirim.filter(
          (k) => !data.items.find((i) => i.id === k.order_item_id)?.hasil,
        ).length;
      const akanLanjut = Boolean(
        autoLanjut && berikutnya && onLanjutBerikutnya,
      );
      toast.success(
        akanLanjut
          ? `${data?.order?.no_lab || ""}: ${res.jumlah} hasil diverifikasi → membuka ${berikutnya.no_lab}`
          : `${res.jumlah} hasil diverifikasi${sisa > 0 ? ` · ${sisa} pemeriksaan masih dalam proses` : ""}`,
      );
      setPeringatan(null);
      onChanged?.();
      if (akanLanjut) {
        onLanjutBerikutnya(berikutnya);
        return;
      }
      await isi();
    } catch (err) {
      toast.error(
        tersimpan
          ? `Hasil tersimpan, tetapi verifikasi gagal: ${err?.message || ""}`
          : err?.message || "Gagal memverifikasi hasil",
      );
      setPeringatan(null);
      await isi();
      onChanged?.();
    } finally {
      setMemverifikasi(false);
      if (!berhasil) setPeringatan(null);
    }
  }

  // Ctrl+Enter (⌘+Enter) = Simpan & verifikasi dari mana saja (tidak melewati dialog peringatan klinis).
  const verifikasiRef = useRef(null);
  verifikasiRef.current = () => {
    if (peringatan || !bisaVerifikasi || memverifikasi || saving) return;
    mulaiVerifikasi();
  };
  useEffect(() => {
    function onKey(e) {
      if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      verifikasiRef.current?.();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (loading) {
    return (
      <div
        className="space-y-3"
        aria-busy="true"
        aria-label="Memuat hasil pemeriksaan"
      >
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-5 w-64 rounded-lg" />
        <Skeleton className="h-52 w-full rounded-xl" />
      </div>
    );
  }
  if (!data) {
    return (
      <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
        Order tidak ditemukan.
      </p>
    );
  }

  const order = data.order;
  const akanAutoLanjut = Boolean(
    autoLanjut && berikutnya && onLanjutBerikutnya,
  );

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-slate-200 bg-card px-3.5 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <p className="tnum text-[13px] font-bold">{order.no_lab}</p>
          {order.prioritas === "cito" ? (
            <StatusBadge tone="red">CITO</StatusBadge>
          ) : null}
          <p className="text-[13px] font-semibold">{order.nama_pasien}</p>
          <span className="text-[11px] text-muted-foreground">
            {order.no_rm} ·{" "}
            {order.jenis_kelamin === "P" ? "Perempuan" : "Laki-laki"} ·{" "}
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
        <span className="font-semibold text-foreground">
          {ringkas.total} pemeriksaan
        </span>
        <span>· belum diisi {ringkas.belum}</span>
        <span>· diperiksa {ringkas.diperiksa}</span>
        <span>· diverifikasi {ringkas.diverifikasi}</span>
        <span>· divalidasi {ringkas.divalidasi}</span>
        {sorotan.kritis > 0 ? (
          <StatusBadge tone="red">{sorotan.kritis} kritis</StatusBadge>
        ) : null}
        {sorotan.abnormal > 0 ? (
          <StatusBadge tone="yellow">{sorotan.abnormal} abnormal</StatusBadge>
        ) : null}
        {sorotan.delta > 0 ? (
          <StatusBadge tone="yellow">{sorotan.delta} delta &gt;50%</StatusBadge>
        ) : null}
      </div>

      {!bolehInput ? (
        <p className="rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[12px] font-semibold text-yellow-800">
          Hanya analis yang dapat mengisi atau mengubah hasil pemeriksaan.
        </p>
      ) : null}

      {pakaiTab ? (
        <div
          ref={tabRef}
          role="tablist"
          aria-label="Bagian pemeriksaan"
          className="flex gap-1.5 overflow-x-auto pb-1"
        >
          {[
            ...daftarTab,
            {
              nama: SEMUA,
              label: "Semua",
              total: data.items.length,
              terisi: daftarTab.reduce((n, t) => n + t.terisi, 0),
            },
          ].map((t) => {
            const dipilih = t.nama === tabAktif;
            return (
              <button
                key={t.nama}
                type="button"
                role="tab"
                aria-selected={dipilih}
                onClick={() => bukaTab(t.nama)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-semibold",
                  dipilih
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-white hover:bg-muted",
                )}
              >
                {t.label || t.nama}
                <span
                  className={cn(
                    "tnum rounded px-1 text-[11px]",
                    dipilih
                      ? "bg-white/20"
                      : t.terisi === t.total
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-600",
                  )}
                  title={`${t.terisi} dari ${t.total} terisi`}
                >
                  {t.terisi}/{t.total}
                </span>
                {t.kritis || t.galat ? (
                  <span
                    className="h-2 w-2 rounded-full bg-red-600 ring-1 ring-white"
                    role="img"
                    aria-label={t.galat ? "Ada isian bermasalah" : "Ada nilai kritis"}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      <div
        ref={wadahRef}
        className="max-h-[65vh] overflow-auto rounded-lg border border-border"
      >
        <table className="w-full text-[12px]">
          <thead className="sticky top-0 z-10 bg-slate-100/95 backdrop-blur">
            <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-2.5 py-1.5 font-semibold">Pemeriksaan</th>
              <th className="px-2.5 py-1.5 font-semibold">Hasil</th>
              <th className="px-2.5 py-1.5 font-semibold">Rujukan</th>
              <th className="px-2.5 py-1.5 font-semibold">Sebelumnya</th>
              <th className="px-2.5 py-1.5 font-semibold">
                Catatan / Alat / Lot
              </th>
            </tr>
          </thead>
          <tbody ref={tbodyRef}>
            {itemTampil.map((it) => {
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
                  onPindahBaris={pindahBaris}
                />
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {bolehInput ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={saving || !adaYangBisaDiubah}
              onClick={simpanSemua}
              title={
                adaYangBisaDiubah
                  ? undefined
                  : "Semua hasil sudah diverifikasi atau divalidasi, jadi tidak bisa diubah di sini."
              }
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Simpan hasil
            </Button>
          ) : null}

          {bolehInput ? (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!bisaVerifikasi || memverifikasi || saving}
              onClick={mulaiVerifikasi}
              title={
                bisaVerifikasi
                  ? akanAutoLanjut
                    ? `Ctrl+Enter · Simpan, verifikasi, lalu langsung buka ${berikutnya.no_lab} (${berikutnya.nama_pasien})`
                    : "Ctrl+Enter · Simpan lalu verifikasi hasil yang sudah diisi (cek QC, delta, nilai kritis, linearitas)"
                  : "Belum ada hasil yang diisi"
              }
            >
              {memverifikasi ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              {akanAutoLanjut
                ? "Simpan, verifikasi & lanjut"
                : "Simpan & verifikasi"}
              {akanAutoLanjut ? <ArrowRight className="h-3.5 w-3.5" /> : null}
            </Button>
          ) : null}

          {berikutnya &&
          onLanjutBerikutnya &&
          (!bolehInput || !akanAutoLanjut || !adaYangBisaDiubah) ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={saving || memverifikasi}
              onClick={() => onLanjutBerikutnya(berikutnya)}
              title={`Buka langsung ${berikutnya.no_lab} (${berikutnya.nama_pasien})`}
            >
              Order berikutnya: {berikutnya.no_lab}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          ) : null}

          {bolehInput && berikutnya && onLanjutBerikutnya ? (
            <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-foreground">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-primary"
                checked={autoLanjut}
                onChange={(e) => {
                  setAutoLanjut(e.target.checked);
                  setAutoLanjutHasil(e.target.checked);
                }}
              />
              Otomatis lanjut ke order berikutnya
              {sisaAntrean > 0 ? (
                <span className="tnum text-[11px] text-muted-foreground">
                  ({sisaAntrean} tersisa)
                </span>
              ) : null}
            </label>
          ) : null}
        </div>

        {pakaiTab && adaYangBisaDiubah ? (
          <p className="text-[11px] text-muted-foreground">
            Simpan dan verifikasi mencakup semua tab, bukan hanya yang sedang dibuka.
          </p>
        ) : null}
        <p className="text-[11px] text-muted-foreground">
          {bolehInput && !adaYangBisaDiubah
            ? "Semua hasil sudah diverifikasi atau divalidasi, jadi tidak bisa diubah di sini."
            : "Pintasan: Enter / ↑↓ pindah baris hasil · Shift+Enter baris sebelumnya · Ctrl+Enter Simpan & verifikasi."}
        </p>
      </div>

      <Dialog
        open={!!peringatan}
        onOpenChange={(v) => !v && setPeringatan(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[15px]">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Cek otomatis sebelum verifikasi
            </DialogTitle>
            <DialogDescription className="text-[12px]">
              Tinjau temuan berikut. Verifikasi berarti Anda menyatakan hasil
              sudah diperiksa ulang.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-[50vh] space-y-1.5 overflow-y-auto text-[12px]">
            {(peringatan?.daftar || []).map((p, i) => (
              <li
                key={i}
                className={
                  p.merah
                    ? "rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-800"
                    : "rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-amber-900"
                }
              >
                <span className="font-semibold">{p.jenis}</span> · {p.teks}
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-[12px]"
              onClick={() => setPeringatan(null)}
            >
              Periksa lagi
            </Button>
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={memverifikasi}
              onClick={() => jalankanVerifikasi(peringatan?.kirim || [])}
            >
              {memverifikasi ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              Tetap verifikasi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
