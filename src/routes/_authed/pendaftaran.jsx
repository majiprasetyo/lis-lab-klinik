import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { CariPasienKunci } from "@/components/pendaftaran/CariPasienKunci";
import { FormPasienBaru } from "@/components/pendaftaran/FormPasienBaru";
import { DataKlinisForm } from "@/components/pendaftaran/DataKlinisForm";
import { SumberPermintaanField } from "@/components/pendaftaran/SumberPermintaanField";
import { TujuanKunjunganField } from "@/components/pendaftaran/TujuanKunjunganField";
import { PermohonanSuratForm } from "@/components/pendaftaran/PermohonanSuratForm";
import { PilihPemeriksaan } from "@/components/pendaftaran/PilihPemeriksaan";
import { StripPasien } from "@/components/pendaftaran/StripPasien";
import { PanelTerpilih } from "@/components/pendaftaran/PanelTerpilih";
import { OrderSummary } from "@/components/pendaftaran/OrderSummary";
import { PenjaminBpjsField } from "@/components/pendaftaran/PenjaminBpjsField";
import { PeringatanBpjs } from "@/components/pendaftaran/PeringatanBpjs";
import { PatientSheet } from "@/components/pasien/PatientSheet";
import { daftarAktif } from "@/lib/lab-api";
import { SiapCetakLabel } from "@/components/pendaftaran/SiapCetakLabel";
import { BilahAntrean } from "@/components/pendaftaran/BilahAntrean";
import { daftarDokter, dokterBawaan } from "@/lib/dokter";
import { namaDokterValid } from "@/lib/nama-dokter";
import { CATATAN_APS, PENGIRIM_APS, labelAsalPerujuk, metaSumber } from "@/lib/konsul";
import { LABEL_PENJAMIN } from "@/lib/fktp-mitra";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";
import { umurTahun } from "@/lib/persetujuan";
import { PAKET_SKS } from "@/lib/katalog-sks";
import {
  TUJUAN_SURAT,
  keteranganSurat,
  labelTujuanSurat,
  paketSurat,
  suratTanpaTes,
  wajibTanyaObat,
} from "@/lib/tujuan-surat";
import { LOKASI_DEFAULT, LOKASI_SAMPEL_KIRIMAN } from "@/lib/quicktext";
import { WILAYAH_DEFAULT } from "@/lib/wilayah";
import { tanggalJakarta } from "@/lib/waktu";
import {
  buatOrderFn,
  klinisTerakhirFn,
  riwayatBpjsFn,
  saranAsalRuangFn,
  simpanData,
  ubahStatusAntreanFn,
} from "@/lib/server-fns";
import { seringDipakaiFn } from "@/lib/sering-fns";
import { periksaFrekuensiBpjs } from "@/lib/frekuensi-bpjs";
import { kodeDicover, pisahCakupan } from "@/lib/fktp-mitra";
import { labelProgram, programProlanis, saranKlinisProlanis } from "@/lib/prolanis";
import { ICD10_BAWAAN } from "@/lib/icd10";
import { lompatKeIsian } from "@/lib/lompat-isian";
import { formatTanggal } from "@/lib/format";
import { useAuth } from "@/lib/AuthContext";
import { canCekPcare, canRegister } from "@/lib/roles";

export const Route = createFileRoute("/_authed/pendaftaran")({
  component: PendaftaranPage,
  head: () => ({
    meta: [{ title: "Pendaftaran Pasien · LIS Labkes Purwakarta" }],
  }),
});

const KLINIS_KOSONG = {
  // Tujuan kunjungan: lab, surat keterangan, atau keduanya. Surat saja = tanpa pengantar & diagnosis.
  tujuan_lab: true,
  tujuan_surat: [],
  keperluan_surat: "",
  sumber_permintaan: "",
  penjamin: "umum",
  no_kartu_bpjs: "",
  jenis_layanan_bpjs: "",
  fktp_mitra_id: "",
  no_rujukan: "",
  asal_perujuk: "",
  nama_faskes_perujuk: "",
  dokter_pengirim: "",
  nomor_surat: "",
  tanggal_surat: "",
  diagnosis_klinis: "",
  // Bawaan Z01.7 (pemeriksaan laboratorium); bisa diganti bila pengantar menyebut diagnosis lain.
  diagnosis_icd10_kode: ICD10_BAWAAN.kode,
  diagnosis_icd10_display: ICD10_BAWAAN.display,
  obat_dikonsumsi: "",
  lama_konsumsi_obat: "",
  pengirim_nama: "",
  pengirim_telp: "",
  asal_ruang: "",
  lokasi_pengambilan: LOKASI_DEFAULT,
  waktu_ambil_luar: "",
  pengambil_luar: "",
  prioritas: "rutin",
  dokter_pj_staff_id: "",
  info_tambahan: "",
  aps_pernyataan: false,
};

/** Data awal pasien baru — dibuat di database LIS saat order disimpan. */
const KOSONG_PASIEN_BARU = {
  nama: "",
  tgl_lahir: "",
  jenis_kelamin: "",
  nik: "",
  no_kartu_bpjs: "",
  status_perkawinan: "",
  alamat: "",
  alamat_jalan: "",
  rt: "",
  rw: "",
  ...WILAYAH_DEFAULT,
  kecamatan_kode: "",
  kecamatan: "",
  desa_kode: "",
  desa: "",
  no_hp: "",
};

/** Isian "Lengkapi" milik panel 2 (sumber permintaan & penjamin). */
const KURANG_SUMBER = new Set([
  "sumber permintaan",
  "nomor kartu BPJS",
  "jenis layanan BPJS",
  "FKTP mitra",
]);

/** Nomor panel tempat isian `kurang` berada: 1 pasien, 2 sumber, 3 klinis, 4 pemeriksaan. */
function panelKurang(k) {
  if (k === "pasien" || k.endsWith("pasien baru")) return 1;
  if (KURANG_SUMBER.has(k)) return 2;
  if (k.startsWith("pemeriksaan")) return 4;
  return 3;
}

const gabung = (...xs) => xs.filter((x) => String(x || "").trim()).join(" · ");

/** Peringatan order ganda: tes yang sama dalam sekian hari terakhir. */
const HARI_ORDER_GANDA = 7;

/** Isian wajib jalur bawa surat pengantar. */
const WAJIB_PENGANTAR = [
  ["asal_perujuk", "asal perujuk"],
  ["nama_faskes_perujuk", "nama faskes perujuk"],
  ["dokter_pengirim", "nama dokter pengirim"],
  ["pengirim_telp", "telepon pengirim"],
  ["tanggal_surat", "tanggal surat"],
  ["diagnosis_klinis", "diagnosis"],
  ["diagnosis_icd10_kode", "kode ICD-10"],
  ["diagnosis_icd10_display", "nama diagnosis ICD-10"],
  ["asal_ruang", "asal ruang"],
  ["lokasi_pengambilan", "lokasi pengambilan"],
];

function PendaftaranPage() {
  const { user } = useAuth();
  const boleh = canRegister(user);
  const navigate = useNavigate();
  const buatOrder = useServerFn(buatOrderFn);
  const saranAsal = useServerFn(saranAsalRuangFn);
  const muatRiwayatBpjs = useServerFn(riwayatBpjsFn);
  const muatKlinisTerakhir = useServerFn(klinisTerakhirFn);
  const muatSering = useServerFn(seringDipakaiFn);
  const simpanPasien = useServerFn(simpanData);
  const ubahStatusAntrean = useServerFn(ubahStatusAntreanFn);

  const [antreanAktif, setAntreanAktif] = useState(null);
  const [tests, setTests] = useState([]);
  const [paketMaster, setPaketMaster] = useState([]);
  const [fktpList, setFktpList] = useState([]);
  const [seringKode, setSeringKode] = useState([]);
  const [seringPaketKode, setSeringPaketKode] = useState([]);
  const [dokter, setDokter] = useState([]);
  const [saranRuang, setSaranRuang] = useState({ instansi: [], faskes: [] });
  const [loading, setLoading] = useState(true);
  const [patient, setPatient] = useState(null);
  const [pasienBaru, setPasienBaru] = useState(null);
  // Tanggal surat default hari ini (Asia/Jakarta), tetap bisa diubah.
  const [form, setForm] = useState(() => ({
    ...KLINIS_KOSONG,
    tanggal_surat: tanggalJakarta(),
  }));
  const [selected, setSelected] = useState({});
  const [paketDipilih, setPaketDipilih] = useState({});
  const [sheetPasien, setSheetPasien] = useState(false);
  const [ubahPasien, setUbahPasien] = useState(false);
  const [saving, setSaving] = useState(false);
  const [riwayatBpjs, setRiwayatBpjs] = useState([]);
  const [kunjunganPasien, setKunjunganPasien] = useState([]);
  const [pcare, setPcare] = useState({
    memuat: false,
    status: "belum_dicek",
    waktu: "",
    faskes: "",
    hasil: null,
    pesan: "",
  });

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [t, pk, d, saran, fk] = await Promise.all([
        daftarAktif("Test", {}, { sort: "urutan", limit: 500 }),
        daftarAktif("Paket", { aktif: { $ne: false } }, { sort: "nama", limit: 300 }),
        daftarDokter(),
        saranAsal().catch(() => ({ instansi: [], faskes: [] })),
        daftarAktif(
          "Instansi",
          { jenis: "fktp_mitra", aktif: { $ne: false } },
          { sort: "nama", limit: 100 }
        ).catch(() => []),
      ]);
      setFktpList(fk);
      setTests(t);
      setPaketMaster(pk);
      setDokter(d);
      const pj = dokterBawaan(d);
      if (pj) setForm((f) => (f.dokter_pj_staff_id ? f : { ...f, dokter_pj_staff_id: pj.id }));
      setSaranRuang(saran || { instansi: [], faskes: [] });
    } finally {
      setLoading(false);
    }
  }, [saranAsal]);

  useEffect(() => {
    muat();
  }, [muat]);

  // Riwayat BPJS pasien hanya dimuat bila order memakai penjamin BPJS.
  useEffect(() => {
    if (form.penjamin !== "bpjs" || !patient?.id) {
      setRiwayatBpjs([]);
      return;
    }
    let batal = false;
    muatRiwayatBpjs({ data: { patient_id: patient.id } })
      .then((rows) => {
        if (!batal) setRiwayatBpjs(rows || []);
      })
      .catch(() => {
        if (!batal) setRiwayatBpjs([]);
      });
    return () => {
      batal = true;
    };
  }, [form.penjamin, patient?.id, muatRiwayatBpjs]);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
    // Nomor kartu berubah → status cek peserta lama tidak berlaku.
    if (key === "no_kartu_bpjs") {
      setPcare({
        memuat: false,
        status: "belum_dicek",
        waktu: "",
        faskes: "",
        hasil: null,
        pesan: "",
      });
    }
  }

  /** Terapkan data hasil cek PCare ke data pasien (satu atau beberapa field). */
  const terapkanPcare = useCallback(
    async (patch, otomatis) => {
      if (!patient?.id || !Object.keys(patch || {}).length) return;
      try {
        const res = await simpanPasien({
          data: {
            tabel: "Patient",
            aksi: "update",
            id: patient.id,
            data: { ...patient, ...patch },
          },
        });
        const rec = res?.record || { ...patient, ...patch };
        setPatient(rec);
        toast.success(
          otomatis ? "Data pasien dilengkapi dari PCare" : "Data pasien diperbarui dari PCare"
        );
      } catch (err) {
        toast.error(err?.message || "Gagal memperbarui data pasien");
      }
    },
    [patient, simpanPasien]
  );

  // Chip cepat: tes satuan & paket terbanyak dipakai 90 hari terakhir.
  useEffect(() => {
    let batal = false;
    muatSering()
      .then((hasil) => {
        if (batal) return;
        setSeringKode((hasil?.tes || []).map((r) => r.test_kode).filter(Boolean));
        setSeringPaketKode((hasil?.paket || []).map((r) => r.paket_kode).filter(Boolean));
      })
      .catch(() => {});
    return () => {
      batal = true;
    };
  }, [muatSering]);

  /** Pasien baru (belum terdaftar di LIS) — dibuat saat order disimpan. */
  function isiPasienBaru(patch) {
    if (patch === null) {
      setPasienBaru(null);
      return;
    }
    setPasienBaru((lama) => ({
      ...KOSONG_PASIEN_BARU,
      ...(lama || {}),
      ...patch,
    }));
  }

  function pilihPasien(p) {
    const kartu = p?.no_kartu_bpjs || "";
    setPatient(p);
    setPasienBaru(null);
    setForm((f) => ({ ...f, no_kartu_bpjs: kartu }));
    // Status cek peserta milik pasien sebelumnya tidak berlaku untuk pasien baru.
    setPcare((lama) =>
      kartu && lama?.hasil?.no_kartu === kartu
        ? lama
        : {
            memuat: false,
            status: "belum_dicek",
            waktu: "",
            faskes: "",
            hasil: null,
            pesan: "",
          }
    );
  }

  /** Hasil cek peserta dari kolom NIK / no. kartu: isi kartu BPJS + status cek. */
  const terapkanHasilPcare = useCallback((res) => {
    if (!res?.ok) {
      setPcare({
        memuat: false,
        status: "gagal",
        waktu: "",
        faskes: "",
        hasil: null,
        pesan: res?.message || "Peserta tidak ditemukan.",
        dari_cache: false,
      });
      return;
    }
    const isi = res.data || {};
    setForm((f) => ({ ...f, no_kartu_bpjs: isi.no_kartu || f.no_kartu_bpjs }));
    setPcare({
      memuat: false,
      status: isi.aktif ? "aktif" : "tidak_aktif",
      waktu: res.waktu || new Date().toISOString(),
      faskes: isi.faskes_terdaftar || "",
      hasil: isi,
      pesan: "",
      dari_cache: !!res.dari_cache,
    });
  }, []);

  // Peserta Prolanis/PRB aktif (dari cek PCare via NIK / no. kartu): penjamin BPJS +
  // jenis layanan Prolanis/PRB otomatis, diagnosis & obat diisi awal bila masih kosong.
  const prolanisRef = useRef("");
  const tujuanRef = useRef([]);
  tujuanRef.current = form.tujuan_surat;
  useEffect(() => {
    const hasil = pcare?.hasil;
    const prog = programProlanis(hasil);
    if (!hasil?.aktif || !prog.ikut) return;
    const kunci = `${hasil.no_kartu || ""}|${patient?.id || ""}`;
    if (prolanisRef.current === kunci) return;
    prolanisRef.current = kunci;
    // Permohonan surat tidak dijamin Prolanis: penjamin & isian klinis tidak diubah.
    if (tujuanRef.current.length) return;

    const saran = saranKlinisProlanis(prog);
    setForm((f) => {
      const isi = {
        ...f,
        penjamin: "bpjs",
        jenis_layanan_bpjs: "prolanis_prb",
      };
      if (!String(f.diagnosis_klinis || "").trim()) Object.assign(isi, saran);
      return isi;
    });
    toast.success(`Peserta ${labelProgram(prog)} — penjamin BPJS (Prolanis/PRB) diisi otomatis.`);

    if (!patient?.id) return;
    muatKlinisTerakhir({ data: { patient_id: patient.id } })
      .then((lalu) => {
        if (!lalu || !String(lalu.obat_dikonsumsi || "").trim()) return;
        setForm((f) =>
          String(f.obat_dikonsumsi || "").trim()
            ? f
            : {
                ...f,
                obat_dikonsumsi: lalu.obat_dikonsumsi,
                lama_konsumsi_obat: f.lama_konsumsi_obat || lalu.lama_konsumsi_obat || "",
              }
        );
        toast.info(
          `Obat diisi dari order ${lalu.no_lab || "sebelumnya"} — cek lagi dengan pasien.`
        );
      })
      .catch(() => {});
  }, [pcare?.hasil, patient?.id, muatKlinisTerakhir]);

  /** Gulir & fokus ke bagian form berikutnya setelah data pasien terisi. */
  function fokusKe(id) {
    setTimeout(() => {
      const el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      const target = el.querySelector("input, select, button");
      if (target) target.focus({ preventScroll: true });
    }, 250);
  }

  /** Asal ruang otomatis dari asal perujuk + nama faskes, mis. "Puskesmas Munjuljaya". */
  const asalOtomatis = useMemo(() => {
    if (form.sumber_permintaan !== "pengantar_luar") return "";
    const label = form.asal_perujuk ? labelAsalPerujuk(form.asal_perujuk) : "";
    const faskes = String(form.nama_faskes_perujuk || "").trim();
    if (label && faskes) {
      return faskes.toLowerCase().startsWith(label.toLowerCase()) ? faskes : `${label} ${faskes}`;
    }
    return label || faskes;
  }, [form.sumber_permintaan, form.asal_perujuk, form.nama_faskes_perujuk]);

  // Isi otomatis hanya bila petugas belum mengubah nilainya sendiri.
  const asalOtomatisRef = useRef("");
  useEffect(() => {
    setForm((f) => {
      if (f.asal_ruang && f.asal_ruang !== asalOtomatisRef.current) return f;
      if (!asalOtomatis) {
        return f.asal_ruang === asalOtomatisRef.current ? f : { ...f, asal_ruang: "" };
      }
      return { ...f, asal_ruang: asalOtomatis };
    });
    asalOtomatisRef.current = asalOtomatis;
  }, [asalOtomatis]);

  const saranAsalRuang = useMemo(
    () => [...saranRuang.faskes, ...saranRuang.instansi],
    [saranRuang]
  );

  function toggleTest(t) {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[t.kode]) delete next[t.kode];
      else next[t.kode] = t;
      return next;
    });
  }

  /** "Ulangi order": centang lagi paket & tes satuan dari kunjungan sebelumnya. */
  function ulangiOrder(k) {
    const petaPaket = new Map(paketMaster.map((p) => [p.kode || p.id, p]));
    const tambahPaket = {};
    const tambahTes = {};
    const hilang = [];
    (k.paket || []).forEach((pk) => {
      const p = petaPaket.get(pk.kode);
      if (!p || p.aktif === false) hilang.push(pk.nama);
      else if (!paketDipilih[pk.kode]) tambahPaket[pk.kode] = p;
    });
    (k.satuan || []).forEach((it) => {
      const t = petaTest.get(it.kode);
      if (!t || t.aktif === false) hilang.push(it.nama);
      else if (!selected[it.kode]) tambahTes[it.kode] = t;
    });
    const n = Object.keys(tambahPaket).length + Object.keys(tambahTes).length;
    if (n) {
      setPaketDipilih((prev) => ({ ...prev, ...tambahPaket }));
      setSelected((prev) => ({ ...prev, ...tambahTes }));
    }
    if (!form.sumber_permintaan) set("sumber_permintaan", "pengantar_luar");
    if (hilang.length) {
      toast.warning(`Tidak tersedia lagi di master: ${hilang.join(", ")}`);
    } else if (n) {
      toast.success(`${n} paket/pemeriksaan dari ${k.no_lab || "kunjungan lalu"} dicentang.`);
    } else {
      toast.info("Semua pemeriksaan kunjungan itu sudah tercentang.");
    }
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

  /** Pilih/lepas surat: paketnya ikut terpilih/terlepas, surat saja dicatat atas permintaan sendiri. */
  function pilihSurat(jenis) {
    const lepas = form.tujuan_surat.includes(jenis);
    const daftarSurat = lepas
      ? form.tujuan_surat.filter((j) => j !== jenis)
      : [...form.tujuan_surat, jenis];
    const p = paketSurat(jenis, paketMaster, petaTest);
    if (p) {
      const kunci = p.kode || p.id;
      setPaketDipilih((prev) => {
        const next = { ...prev };
        if (lepas) delete next[kunci];
        else next[kunci] = p;
        return next;
      });
    } else if (!lepas) {
      toast.warning(
        `Paket untuk ${TUJUAN_SURAT[jenis].label} belum ada. Pasang di Master Pemeriksaan, atau pilih pemeriksaannya manual.`,
        { duration: 9000 }
      );
    }
    const bpjs = !lepas && form.penjamin === "bpjs";
    if (bpjs) toast.info("Penjamin diubah ke Umum: surat keterangan tidak dijamin BPJS.");
    // Surat pertama menggantikan tujuan lab, kecuali petugas sudah menjawab soal surat pengantar.
    const lab = !daftarSurat.length || (form.tujuan_lab && !!form.sumber_permintaan);
    const sumberLab = form.tujuan_lab ? form.sumber_permintaan : "";
    setForm((f) => ({
      ...f,
      tujuan_surat: daftarSurat,
      keperluan_surat: daftarSurat.length ? f.keperluan_surat : "",
      tujuan_lab: lab,
      sumber_permintaan: lab ? sumberLab : "aps",
      penjamin: bpjs ? "umum" : f.penjamin,
      // Pernyataan menyebut surat yang diminta, jadi harus dicentang ulang bila berubah.
      aps_pernyataan: false,
    }));
  }

  /** Nyalakan/matikan tujuan pemeriksaan lab (bisa bersamaan dengan surat, mis. MCU + surat). */
  function pilihLab() {
    if (!form.tujuan_surat.length) return;
    setForm((f) => ({
      ...f,
      tujuan_lab: !f.tujuan_lab,
      sumber_permintaan: f.tujuan_lab ? "aps" : "",
    }));
  }

  /** Hapus satu tes dari panel Terpilih — tes paket ikut melepas paketnya. */
  function hapusTes(t) {
    Object.values(paketDipilih)
      .filter((p) => (Array.isArray(p.test_kode) ? p.test_kode : []).includes(t.kode))
      .forEach((p) => togglePaket(p));
    if (selected[t.kode]) toggleTest(t);
  }

  function kosongkanPemeriksaan() {
    setSelected({});
    setPaketDipilih({});
  }

  const petaTest = useMemo(() => new Map(tests.map((t) => [t.kode, t])), [tests]);

  /** Tes yang masuk order lewat paket, beserta nama paketnya. */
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

  /** Seluruh tes order: tes dari paket lebih dahulu, lalu tes satuan tanpa duplikat. */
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

  /** Tes terpilih yang sudah dipesan pasien ini dalam 7 hari terakhir (cegah order ganda). */
  const tesGanda = useMemo(() => {
    if (!kunjunganPasien.length || !tes.length) return [];
    const batas = Date.now() - HARI_ORDER_GANDA * 24 * 3600 * 1000;
    const hasil = [];
    tes.forEach((t) => {
      const k = kunjunganPasien.find((v) => {
        const w = Date.parse(v.tanggal);
        return Number.isFinite(w) && w >= batas && (v.kode_tes || []).includes(t.kode);
      });
      if (k) hasil.push({ nama: t.nama, tanggal: k.tanggal, no_lab: k.no_lab });
    });
    return hasil;
  }, [kunjunganPasien, tes]);

  // Item fisik surat sehat bertarif 0 hanya bermakna bersama paketnya (tarif SKS satu harga).
  const paketSks = useMemo(
    () =>
      paketMaster.find((p) => String(p.kode || "").toUpperCase() === PAKET_SKS.kode) ||
      paketMaster.find((p) => (p.nama || "").toLowerCase() === PAKET_SKS.nama.toLowerCase()),
    [paketMaster]
  );
  const fisikTanpaPaket = useMemo(() => {
    const sehat = (t) => Array.isArray(t?.dasar_surat) && t.dasar_surat.includes("sehat_jasmani");
    const adaPaketSehat = Object.values(paketDipilih).some((p) =>
      (Array.isArray(p.test_kode) ? p.test_kode : []).some((k) => sehat(petaTest.get(k)))
    );
    if (adaPaketSehat) return [];
    return Object.values(selected).filter((t) => sehat(t) && !(Number(t.tarif) > 0));
  }, [paketDipilih, selected, petaTest]);

  /** Total tarif: paket memakai tarif paket, tes satuan di luar paket memakai tarif tes. */
  const biaya = useMemo(() => {
    const daftarPaket = Object.values(paketDipilih).map((p) => ({
      nama: p.nama,
      tarif: Number(p.tarif) || 0,
    }));
    const tesSatuan = Object.values(selected).filter((t) => !dariPaket.has(t.kode));
    const totalSatuan = tesSatuan.reduce((n, t) => n + (Number(t.tarif) || 0), 0);
    // Tes satuan bertarif 0 ikut terhitung Rp 0: tampilkan sebagai peringatan. Item fisik
    // surat sehat memang bertarif 0 (dibayar lewat paketnya), jadi tidak ikut.
    const tanpaTarif = tesSatuan
      .filter((t) => !(Number(t.tarif) > 0))
      .filter((t) => !(Array.isArray(t.dasar_surat) && t.dasar_surat.includes("sehat_jasmani")))
      .map((t) => t.nama);
    return {
      total: daftarPaket.reduce((n, p) => n + p.tarif, 0) + totalSatuan,
      paket: daftarPaket,
      satuan: { jumlah: tesSatuan.length, total: totalSatuan },
      tanpaTarif,
    };
  }, [paketDipilih, selected, dariPaket]);

  const konsul = form.sumber_permintaan === "konsul_dokter_jaga";
  const aps = form.sumber_permintaan === "aps";
  const surat = form.tujuan_surat.length > 0;
  // Tanpa pengantar & dokter: cukup isian permohonan surat (tes lab tambahan boleh dicentang).
  const suratSaja = surat && aps;
  // Paket NAPZA dipilih tanpa surat: tawarkan suratnya (surat tidak dijamin BPJS, jadi tidak ditawarkan).
  const paketNapza = paketSurat("bebas_narkoba", paketMaster, petaTest);
  const tawarkanSkbn =
    !!paketNapza &&
    !!paketDipilih[paketNapza.kode || paketNapza.id] &&
    !form.tujuan_surat.includes("bebas_narkoba") &&
    form.penjamin !== "bpjs";

  /** FKTP mitra: pisah tagihan tes yang ditanggung FKTP dan yang dibayar pasien. */
  const cakupanFktp = useMemo(() => {
    if (form.penjamin !== "fktp_mitra") return null;
    const fktp = fktpList.find((f) => f.id === form.fktp_mitra_id);
    if (!fktp) return null;
    const dicover = kodeDicover(fktp);
    const baris = [
      ...Object.values(paketDipilih).map((p) => ({
        kode: p.kode,
        tarif: p.tarif,
      })),
      ...Object.values(selected)
        .filter((t) => !dariPaket.has(t.kode))
        .map((t) => ({ kode: t.kode, tarif: t.tarif })),
    ];
    const nama = new Map([
      ...tests.map((t) => [t.kode, t.nama]),
      ...paketMaster.map((p) => [p.kode, `Paket ${p.nama}`]),
    ]);
    return {
      ...pisahCakupan(baris, dicover),
      namaDicover: [...dicover].map((k) => nama.get(k) || k).join(", "),
    };
  }, [
    form.penjamin,
    form.fktp_mitra_id,
    fktpList,
    paketDipilih,
    selected,
    dariPaket,
    tests,
    paketMaster,
  ]);

  /** Peringatan frekuensi klaim non kapitasi (hanya informasi). */
  const peringatanBpjs = useMemo(
    () =>
      form.penjamin === "bpjs" && form.jenis_layanan_bpjs
        ? periksaFrekuensiBpjs({
            tes,
            jenis_layanan: form.jenis_layanan_bpjs,
            riwayat: riwayatBpjs,
          })
        : [],
    [form.penjamin, form.jenis_layanan_bpjs, tes, riwayatBpjs]
  );

  const kurang = useMemo(() => {
    const arr = [];
    if (!patient) {
      if (!pasienBaru) {
        arr.push("pasien");
      } else {
        if (!String(pasienBaru.nama || "").trim()) arr.push("nama pasien baru");
        if (!pasienBaru.tgl_lahir) arr.push("tgl lahir pasien baru");
        if (!pasienBaru.jenis_kelamin) arr.push("jenis kelamin pasien baru");
        if (
          !String(pasienBaru.alamat_jalan || "").trim() &&
          !String(pasienBaru.alamat || "").trim()
        ) {
          arr.push("alamat pasien baru");
        }
        if (
          pasienBaru.domisili_sama === false &&
          !String(pasienBaru.domisili_desa_kode || "").trim() &&
          !String(pasienBaru.domisili_alamat || "").trim()
        ) {
          arr.push("alamat domisili pasien baru");
        }
        if (!String(pasienBaru.no_hp || "").trim()) arr.push("no. HP pasien baru");
      }
    }
    if (!form.sumber_permintaan) arr.push("sumber permintaan");
    if (form.penjamin === "bpjs") {
      if (!String(form.no_kartu_bpjs || "").trim()) arr.push("nomor kartu BPJS");
      if (!form.jenis_layanan_bpjs) arr.push("jenis layanan BPJS");
    }
    if (form.penjamin === "fktp_mitra" && !form.fktp_mitra_id) arr.push("FKTP mitra");
    if (form.tujuan_surat.length) {
      if (String(form.keperluan_surat || "").trim().length < 3) arr.push("keperluan surat");
      if (wajibTanyaObat(form.tujuan_surat) && !String(form.obat_dikonsumsi || "").trim()) {
        arr.push("obat yang diminum");
      }
      if (!form.aps_pernyataan) arr.push("persetujuan pemohon surat");
      // Jalur konsultasi: pemeriksaan dipilih dokter.
      if (form.sumber_permintaan && form.sumber_permintaan !== "konsul_dokter_jaga") {
        suratTanpaTes(form.tujuan_surat, tes).forEach((j) =>
          arr.push(`pemeriksaan ${TUJUAN_SURAT[j].label}`)
        );
      }
    }
    if (form.sumber_permintaan === "aps" && !form.tujuan_surat.length) {
      if (!String(form.diagnosis_klinis || "").trim()) arr.push("alasan/keperluan pemeriksaan");
      if (!form.aps_pernyataan) arr.push("pernyataan APS pasien");
      if (!tes.length) arr.push("pemeriksaan");
    }
    if (form.sumber_permintaan === "pengantar_luar") {
      WAJIB_PENGANTAR.forEach(([k, label]) => {
        if (!String(form[k] || "").trim()) arr.push(label);
      });
      if (String(form.dokter_pengirim || "").trim() && !namaDokterValid(form.dokter_pengirim)) {
        arr.push("nama dokter pengirim lengkap");
      }
      if (!tes.length) arr.push("pemeriksaan");
      if (form.lokasi_pengambilan === LOKASI_SAMPEL_KIRIMAN) {
        if (!form.waktu_ambil_luar) arr.push("waktu pengambilan sampel");
        if (!String(form.pengambil_luar || "").trim()) arr.push("nama pengambil di faskes perujuk");
      }
    }
    return arr;
  }, [patient, pasienBaru, form, tes]);

  /** Panel 1–3 yang isian wajibnya sudah lengkap. */
  const selesai = useMemo(() => {
    const s = { 1: true, 2: true, 3: true };
    kurang.forEach((k) => {
      s[panelKurang(k)] = false;
    });
    return s;
  }, [kurang]);

  // Panel yang sedang dikerjakan (tempat fokus berada). Panel sebelumnya yang sudah lengkap
  // menguncup jadi satu baris ringkasan. Pasien & sumber baru menguncup setelah petugas pindah
  // ke data klinis/pemeriksaan, agar kartu pasien (riwayat, ulangi order) tetap terlihat saat
  // memilih sumber permintaan.
  const [aktif, setAktif] = useState(1);
  const tekanRef = useRef(false);
  const tundaRef = useRef(null);
  const jangkarRef = useRef(null);
  /** Pindah panel tanpa menggeser isian yang sedang dipakai (panel di atasnya menguncup). */
  const pindahPanel = useCallback((n) => {
    const el = document.activeElement;
    jangkarRef.current =
      el && el !== document.body ? { el, atas: el.getBoundingClientRect().top } : null;
    setAktif(n);
  }, []);
  useLayoutEffect(() => {
    const j = jangkarRef.current;
    jangkarRef.current = null;
    if (!j?.el.isConnected || !j.el.getClientRects().length) return;
    const geser = j.el.getBoundingClientRect().top - j.atas;
    if (Math.abs(geser) > 1) window.scrollBy({ top: geser, behavior: "instant" });
  }, [aktif]);
  useEffect(() => {
    // Panel baru menguncup setelah ketukan/klik selesai — mencegah isian bergeser di bawah jari
    // atau kursor sebelum klik terdaftar. Di layar sentuh urutannya pointerup → fokus → click,
    // jadi yang ditunggu adalah click; pewaktu hanya cadangan bila tidak ada click (mis. seret).
    let pewaktu;
    const lepas = () => {
      clearTimeout(pewaktu);
      tekanRef.current = false;
      const n = tundaRef.current;
      tundaRef.current = null;
      if (n != null) pindahPanel(n);
    };
    const turun = () => {
      clearTimeout(pewaktu);
      tekanRef.current = true;
    };
    const jadwalkan = (ms) => () => {
      clearTimeout(pewaktu);
      pewaktu = setTimeout(lepas, ms);
    };
    const naik = jadwalkan(400);
    const klik = jadwalkan(0);
    window.addEventListener("pointerdown", turun, true);
    window.addEventListener("pointerup", naik, true);
    window.addEventListener("pointercancel", naik, true);
    window.addEventListener("click", klik, true);
    return () => {
      clearTimeout(pewaktu);
      window.removeEventListener("pointerdown", turun, true);
      window.removeEventListener("pointerup", naik, true);
      window.removeEventListener("pointercancel", naik, true);
      window.removeEventListener("click", klik, true);
    };
  }, [pindahPanel]);
  const masukPanel = (n) => () => {
    if (tekanRef.current) tundaRef.current = n;
    else pindahPanel(n);
  };
  // Panel terjauh yang pernah dicapai: kartu pasien baru menguncup setelah petugas sampai ke
  // data klinis, lalu tetap menguncup walau petugas kembali mengubah sumber/penjamin.
  const puncakRef = useRef(1);
  puncakRef.current = Math.max(puncakRef.current, aktif);
  const kuncup = (n) => selesai[n] && aktif > n && (n > 1 || puncakRef.current > 2);
  const ubahPanel = (n, id) => () => {
    setAktif(n);
    fokusKe(id);
  };

  const ringkasPasien = useMemo(() => {
    const p = patient || pasienBaru;
    if (!p) return "";
    const umur = p.tgl_lahir ? umurTahun(p.tgl_lahir) : null;
    return gabung(
      patient ? "" : "Pasien baru",
      p.nama,
      patient?.no_rm,
      p.jenis_kelamin,
      Number.isFinite(umur) ? `${umur} th` : ""
    );
  }, [patient, pasienBaru]);

  const ringkasSumber = gabung(
    labelTujuanSurat(form.tujuan_surat),
    suratSaja ? "" : metaSumber(form.sumber_permintaan).label,
    LABEL_PENJAMIN[form.penjamin] || form.penjamin,
    form.penjamin === "bpjs" ? LABEL_LAYANAN_BPJS[form.jenis_layanan_bpjs] : "",
    form.penjamin === "fktp_mitra" ? fktpList.find((f) => f.id === form.fktp_mitra_id)?.nama : ""
  );

  const ringkasKlinis = aps
    ? gabung(surat ? form.keperluan_surat : form.diagnosis_klinis)
    : gabung(
        form.asal_ruang,
        form.dokter_pengirim,
        gabung(form.diagnosis_icd10_kode, form.diagnosis_klinis).replace(" · ", " "),
        surat ? form.keperluan_surat : "",
        form.prioritas === "cito" ? "CITO" : ""
      );

  // Ctrl+Enter (⌘+Enter) = Simpan order dari mana saja di halaman ini.
  const simpanRef = useRef(null);
  useEffect(() => {
    function onKey(e) {
      if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      simpanRef.current?.();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function simpan() {
    if (saving) return;
    if (kurang.length) {
      toast.error(`Lengkapi: ${kurang.join(", ")}`);
      lompatKeIsian(kurang[0]);
      return;
    }
    setSaving(true);
    try {
      const res = await buatOrder({
        data: {
          order: {
            patient_id: patient?.id || "",
            no_rm: patient?.no_rm || "",
            nama_pasien: patient?.nama || "",
            tgl_lahir: patient?.tgl_lahir || "",
            jenis_kelamin: patient?.jenis_kelamin || undefined,
            status_perkawinan: patient?.status_perkawinan || "",
            sumber_permintaan: form.sumber_permintaan,
            penjamin: form.penjamin,
            no_kartu_bpjs: form.penjamin === "bpjs" ? form.no_kartu_bpjs : "",
            jenis_layanan_bpjs: form.penjamin === "bpjs" ? form.jenis_layanan_bpjs : "",
            fktp_mitra_id: form.penjamin === "fktp_mitra" ? form.fktp_mitra_id : "",
            no_rujukan: form.penjamin === "fktp_mitra" ? form.no_rujukan : "",
            pcare_cek_status: form.penjamin === "bpjs" ? pcare.status : "belum_dicek",
            pcare_cek_waktu: form.penjamin === "bpjs" ? pcare.waktu : "",
            pcare_faskes_terdaftar: form.penjamin === "bpjs" ? pcare.faskes : "",
            asal_perujuk: form.asal_perujuk,
            nama_faskes_perujuk: form.nama_faskes_perujuk,
            dokter_pengirim: form.dokter_pengirim,
            nomor_surat: form.nomor_surat,
            tanggal_surat: form.tanggal_surat,
            tujuan_surat: form.tujuan_surat,
            keperluan_surat: surat ? form.keperluan_surat.trim() : "",
            diagnosis_klinis: suratSaja
              ? keteranganSurat(form.tujuan_surat, form.keperluan_surat)
              : form.diagnosis_klinis,
            diagnosis_icd10_kode: suratSaja ? ICD10_BAWAAN.kode : form.diagnosis_icd10_kode.trim(),
            diagnosis_icd10_display: suratSaja
              ? ICD10_BAWAAN.display
              : form.diagnosis_icd10_display.trim(),
            obat_dikonsumsi: form.obat_dikonsumsi,
            lama_konsumsi_obat: form.lama_konsumsi_obat,
            pengirim_nama: aps ? PENGIRIM_APS : form.dokter_pengirim,
            aps_pernyataan: aps || surat ? !!form.aps_pernyataan : false,
            pengirim_telp: form.pengirim_telp,
            dokter_pj_staff_id: form.dokter_pj_staff_id || "",
            asal_ruang: form.asal_ruang,
            lokasi_pengambilan: form.lokasi_pengambilan,
            prioritas: form.prioritas,
            info_tambahan: form.info_tambahan,
          },
          pasien_baru:
            patient || !pasienBaru
              ? undefined
              : {
                  ...pasienBaru,
                  no_kartu_bpjs: pasienBaru.no_kartu_bpjs || form.no_kartu_bpjs,
                },
          items: konsul
            ? []
            : tes.map((t) => ({
                test_kode: t.kode,
                test_nama: t.nama,
                paket_kode: paketPerKode.get(t.kode)?.kode || "",
                paket_id: paketPerKode.get(t.kode)?.id || "",
                paket_nama: paketPerKode.get(t.kode)?.nama || "",
                bagian: t.bagian || "",
                jenis_spesimen: t.jenis_spesimen || "",
              })),
          sampel_luar:
            form.lokasi_pengambilan === LOKASI_SAMPEL_KIRIMAN
              ? {
                  waktu_ambil: form.waktu_ambil_luar
                    ? new Date(form.waktu_ambil_luar).toISOString()
                    : "",
                  pengambil_nama: String(form.pengambil_luar || "").trim(),
                }
              : undefined,
        },
      });
      let catatanAntrean = "";
      if (antreanAktif?.id) {
        const okAntrean = await ubahStatusAntrean({
          data: { id: antreanAktif.id, status: "selesai" },
        })
          .then(() => true)
          .catch(() => false);
        if (okAntrean) catatanAntrean = ` · Antrean ${antreanAktif.nomor} selesai`;
      }
      toast.success(
        konsul
          ? `Pasien terdaftar (${res.no_lab}), masuk antrean konsultasi dokter${catatanAntrean}`
          : `Order ${res.no_lab} tersimpan${catatanAntrean}`
      );
      if (res?.pcare?.pesan) {
        if (res.pcare.ok) toast.success(res.pcare.pesan);
        else if (!res.pcare.dilewati) toast.warning(`PCare: ${res.pcare.pesan}`);
      }
      navigate({
        to: "/order/$orderId",
        params: { orderId: res.id },
        // Konsultasi dokter belum punya pemeriksaan → label dicetak setelah dokter memilih tes.
        search: konsul ? {} : { label: 1 },
      });
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan order");
    } finally {
      setSaving(false);
    }
  }
  simpanRef.current = simpan;

  if (!boleh) {
    return (
      <div>
        <PageHeader title="Pendaftaran Pasien" />
        <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Halaman ini hanya untuk petugas pendaftaran dan admin laboratorium.
        </p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Pendaftaran Pasien"
        description="Cari pasien, isi data klinis, lalu pilih pemeriksaan"
      />
      <SiapCetakLabel />
      <BilahAntrean aktif={boleh} onAktifChange={setAntreanAktif} />

      <div className="grid grid-cols-1 gap-3 pb-16 xl:grid-cols-[minmax(0,1fr)_320px] xl:pb-0">
        <div className="space-y-3">
          <Panel
            step="1"
            title="Pasien"
            description="Cari pasien lama atau daftar baru"
            id="panel-pasien"
            onFocusCapture={masukPanel(1)}
            ringkas={kuncup(1) ? ringkasPasien : null}
            onUbah={ubahPanel(1, "panel-pasien")}
          >
            <div className="space-y-2.5">
              <CariPasienKunci
                penjamin={form.penjamin}
                patient={patient}
                onClear={() => {
                  setPatient(null);
                  // Obat & persetujuan milik pasien sebelumnya tidak boleh terbawa.
                  setForm((f) => ({
                    ...f,
                    obat_dikonsumsi: "",
                    lama_konsumsi_obat: "",
                    aps_pernyataan: false,
                  }));
                }}
                onNew={() => setSheetPasien(true)}
                bolehCek={canCekPcare(user)}
                onPilihPasien={pilihPasien}
                onPasienBaru={isiPasienBaru}
                onPcare={terapkanHasilPcare}
                onTerapkan={terapkanPcare}
                onSaranBpjs={() => set("penjamin", "bpjs")}
                onUlangi={ulangiOrder}
                onKunjungan={setKunjunganPasien}
                onFokus={(target) =>
                  fokusKe(target === "nama" ? "pasien-baru-nama" : "tujuan-kunjungan")
                }
              />
              {pasienBaru ? (
                <FormPasienBaru
                  data={pasienBaru}
                  set={(k, v) =>
                    setPasienBaru((p) => ({
                      ...(p || KOSONG_PASIEN_BARU),
                      [k]: v,
                    }))
                  }
                  setPatch={(patch) =>
                    setPasienBaru((p) => ({
                      ...(p || KOSONG_PASIEN_BARU),
                      ...patch,
                    }))
                  }
                />
              ) : null}
            </div>
          </Panel>

          <Panel
            step="2"
            title="Tujuan kunjungan & penjamin"
            description="Wajib. Menentukan alur order dan siapa yang membayar."
            id="panel-sumber"
            onFocusCapture={masukPanel(2)}
            ringkas={kuncup(2) ? ringkasSumber : null}
            onUbah={ubahPanel(2, "panel-sumber")}
          >
            <div className="space-y-3">
              <div id="tujuan-kunjungan">
                <TujuanKunjunganField
                  lab={form.tujuan_lab}
                  surat={form.tujuan_surat}
                  onLab={pilihLab}
                  onSurat={pilihSurat}
                  disabled={loading}
                />
              </div>
              {!form.tujuan_lab ? null : (
                <div id="sumber-permintaan" className="border-t border-border pt-3">
                  <SumberPermintaanField
                    value={form.sumber_permintaan}
                    onChange={(v) => set("sumber_permintaan", v)}
                  />
                </div>
              )}
              <div id="isian-penjamin" className="border-t border-border pt-3">
                <p className="mb-1 text-[12px] font-semibold text-foreground">
                  Penjamin
                  <span className="ml-1 font-normal text-muted-foreground">
                    Umum, BPJS (Prolanis/skrining), atau FKTP mitra
                  </span>
                </p>
                <PenjaminBpjsField
                  form={form}
                  set={set}
                  patient={patient}
                  pcare={pcare}
                  setPcare={setPcare}
                  onTerapkan={terapkanPcare}
                  bolehCek={canCekPcare(user)}
                  fktpList={fktpList}
                  cakupan={cakupanFktp}
                />
                {surat && form.penjamin === "bpjs" ? (
                  <p className="mt-2 rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[12px] text-amber-900">
                    Surat keterangan tidak dijamin BPJS. Buat order terpisah: satu BPJS untuk
                    pemeriksaan lab, satu Umum untuk surat.
                  </p>
                ) : null}
              </div>
            </div>
          </Panel>

          {!form.sumber_permintaan ? (
            <Panel
              step="3"
              title="Data klinis & pemeriksaan"
              description="Jawab pertanyaan sumber permintaan terlebih dahulu"
            >
              <p className="text-[12px] text-muted-foreground">
                Isian berikutnya menyesuaikan apakah pasien membawa surat pengantar atau dikonsulkan
                ke dokter.
              </p>
            </Panel>
          ) : konsul ? (
            <Panel
              step="3"
              title="Konsultasi dokter"
              description="Petugas hanya menyimpan identitas pasien"
            >
              <p className="text-[12px] text-muted-foreground">
                Order disimpan dengan status <strong>Menunggu konsultasi</strong>. Dokter mengisi
                anamnesis, keterangan klinis/diagnosis, dan memilih pemeriksaan sebelum order
                diteruskan ke pendaftaran.
              </p>
              {surat ? (
                <div className="mt-3 border-t border-border pt-3">
                  <PermohonanSuratForm form={form} set={set} />
                </div>
              ) : null}
            </Panel>
          ) : (
            <>
              {suratSaja ? (
                <Panel
                  step="3"
                  title="Permohonan surat"
                  description="Tanpa surat pengantar dan diagnosis. Keperluan ikut terisi saat surat diterbitkan."
                  id="panel-klinis"
                  onFocusCapture={masukPanel(3)}
                  ringkas={kuncup(3) ? ringkasKlinis : null}
                  onUbah={ubahPanel(3, "panel-klinis")}
                >
                  <PermohonanSuratForm form={form} set={set} />
                </Panel>
              ) : aps ? (
                <Panel
                  step="3"
                  title="Atas permintaan sendiri (APS)"
                  description="Tanpa surat pengantar dan tanpa dokter. Pasien memilih pemeriksaan sendiri."
                  id="panel-klinis"
                  onFocusCapture={masukPanel(3)}
                  ringkas={kuncup(3) ? ringkasKlinis : null}
                  onUbah={ubahPanel(3, "panel-klinis")}
                >
                  <div className="space-y-2.5" id="isian-aps">
                    <label className="block">
                      <span className="text-[12px] font-semibold text-foreground">
                        Alasan / keperluan pemeriksaan (kata pasien)
                        <span className="ml-0.5 text-red-600">*</span>
                      </span>
                      <textarea
                        value={form.diagnosis_klinis}
                        onChange={(e) => set("diagnosis_klinis", e.target.value)}
                        rows={2}
                        maxLength={600}
                        placeholder="Contoh: cek rutin kolesterol, syarat kerja, ingin tahu golongan darah"
                        className="mt-1 w-full rounded-md border border-input bg-white px-2.5 py-1.5 text-[13px]"
                      />
                    </label>
                    <label className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-[12px] text-amber-900">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={!!form.aps_pernyataan}
                        onChange={(e) => set("aps_pernyataan", e.target.checked)}
                      />
                      <span>
                        <b>Pasien menyatakan</b> meminta pemeriksaan ini atas kemauan sendiri tanpa
                        permintaan dokter, dan memahami bahwa hasilnya perlu dikonsultasikan ke
                        dokter. Lembar hasil akan memuat catatan: <i>{CATATAN_APS}</i>
                      </span>
                    </label>
                  </div>
                </Panel>
              ) : (
                <Panel
                  step="3"
                  title="Data klinis & surat pengantar"
                  description="Salin sesuai surat pengantar. Petugas tidak menentukan diagnosis."
                  id="panel-klinis"
                  onFocusCapture={masukPanel(3)}
                  ringkas={kuncup(3) ? ringkasKlinis : null}
                  onUbah={ubahPanel(3, "panel-klinis")}
                >
                  <DataKlinisForm
                    form={form}
                    set={set}
                    dokter={dokter}
                    saranAsal={saranAsalRuang}
                  />
                  {surat ? (
                    <div className="mt-3 border-t border-border pt-3">
                      <PermohonanSuratForm form={form} set={set} />
                    </div>
                  ) : null}
                </Panel>
              )}

              <Panel
                step="4"
                onFocusCapture={masukPanel(4)}
                title="Pemeriksaan"
                description="Centang paket atau pemeriksaan, atau cari dengan kotak pencarian."
              >
                <div className="space-y-3">
                  <StripPasien
                    patient={patient}
                    penjamin={form.penjamin}
                    onUbah={() => {
                      setUbahPasien(true);
                      setSheetPasien(true);
                    }}
                  />
                  <PilihPemeriksaan
                    tests={tests}
                    paket={paketMaster}
                    loading={loading}
                    selected={selected}
                    paketDipilih={paketDipilih}
                    dariPaket={dariPaket}
                    peringatan={peringatanBpjs}
                    penjamin={form.penjamin}
                    seringKode={seringKode}
                    seringPaketKode={seringPaketKode}
                    onToggleTest={toggleTest}
                    onTogglePaket={togglePaket}
                    tawaran={
                      tawarkanSkbn ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-sky-200 bg-sky-50 px-2.5 py-2 text-[12px] text-sky-900">
                          <span>
                            Pasien juga perlu <b>{TUJUAN_SURAT.bebas_narkoba.label}</b>? Tarif tetap,
                            cukup isi keperluannya.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              pilihSurat("bebas_narkoba");
                              fokusKe("isian-keperluan-surat");
                            }}
                            className="h-8 shrink-0 rounded border border-sky-300 bg-white px-2.5 text-[12px] font-semibold hover:bg-sky-100"
                          >
                            Ya, sekalian surat
                          </button>
                        </div>
                      ) : null
                    }
                  />
                  {tesGanda.length ? (
                    <div className="rounded border border-amber-300 bg-amber-50 px-2.5 py-2 text-[12px] text-amber-900">
                      <p className="font-semibold">
                        Kemungkinan order ganda — sudah dipesan dalam {HARI_ORDER_GANDA} hari
                        terakhir:
                      </p>
                      <ul className="mt-0.5 list-disc pl-4">
                        {tesGanda.map((g) => (
                          <li key={g.nama}>
                            {g.nama} · {formatTanggal(g.tanggal)}
                            {g.no_lab ? ` (${g.no_lab})` : ""}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-0.5 text-[11px]">
                        {aps
                          ? "Pastikan pasien memang ingin mengulang pemeriksaan ini."
                          : "Pastikan memang diminta ulang di surat pengantar."}
                      </p>
                    </div>
                  ) : null}
                  {fisikTanpaPaket.length ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-300 bg-amber-50 px-2.5 py-2 text-[12px] text-amber-900">
                      <span>
                        <b>{fisikTanpaPaket.map((t) => t.nama).join(", ")}</b> bertarif Rp 0 — hanya
                        berlaku bersama paket {PAKET_SKS.nama}.
                      </span>
                      {paketSks ? (
                        <button
                          type="button"
                          onClick={() => togglePaket(paketSks)}
                          className="h-7 shrink-0 rounded border border-amber-400 bg-white px-2 text-[11px] font-semibold hover:bg-amber-100"
                        >
                          Tambah paket {paketSks.nama}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  {form.penjamin === "bpjs" ? <PeringatanBpjs peringatan={peringatanBpjs} /> : null}
                </div>
              </Panel>
            </>
          )}
        </div>

        <div className="space-y-2.5 xl:sticky xl:top-3 xl:max-h-[calc(100vh-1.5rem)] xl:overflow-y-auto">
          {!konsul ? (
            <PanelTerpilih
              tes={tes}
              paketDipilih={paketDipilih}
              dariPaket={dariPaket}
              penjamin={form.penjamin}
              biaya={biaya}
              cakupan={cakupanFktp}
              onHapusTes={hapusTes}
              onHapusPaket={togglePaket}
              onKosongkan={kosongkanPemeriksaan}
              cito={form.prioritas === "cito"}
              onSave={simpan}
              saving={saving}
              kurangJumlah={kurang.length}
            />
          ) : null}
          <OrderSummary
            patient={patient}
            pasienBaru={pasienBaru}
            form={form}
            tes={tes}
            biaya={biaya}
            kurang={kurang}
            onSave={simpan}
            saving={saving}
            pcare={pcare}
            fktpNama={fktpList.find((f) => f.id === form.fktp_mitra_id)?.nama || ""}
          />
        </div>
      </div>

      <PatientSheet
        open={sheetPasien}
        onOpenChange={(v) => {
          setSheetPasien(v);
          if (!v) setUbahPasien(false);
        }}
        patient={ubahPasien ? patient : null}
        onSaved={(rec) => {
          if (rec?.id) {
            setPatient(rec);
            setPasienBaru(null);
          }
          muat();
        }}
        onPick={(d) => setPatient(d)}
      />
    </div>
  );
}
