import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { auditedWrite } from "@/lib/lab.server";
import {
  daftarPengguna as daftarPenggunaServer,
  setPeranLaboratorium,
  undangPengguna as undangPenggunaServer,
  resetPasswordPengguna as resetPasswordPenggunaServer,
  setAkunBersama,
} from "@/lib/users.server";
import {
  aturPin,
  daftarPetugas,
  hapusPin,
  masukPetugas,
  statusPin,
} from "@/lib/petugas.server";
import {
  cariPasien,
  cariPasienKontak,
  cariPasienKunci,
  cariPasienMirip,
  cariPasienNik,
  kunjunganTerakhir,
  saranJalanDesa,
} from "@/lib/pasien.server";
import { seragamkanPasien } from "@/lib/pasien-seragam.server";
import { kontakBroadcast } from "@/lib/kontak-broadcast.server";
import { rekamMedis } from "@/lib/rekam-medis.server";
import { canLihatRekamMedis } from "@/lib/roles";
import { imporRiwayatLama } from "@/lib/riwayat-lama.server";
import { cariCepatGlobal } from "@/lib/cari-cepat.server";
import {
  buatUlangSertifikatQz,
  infoSertifikatQz,
  tandatanganiQz,
} from "@/lib/qz-tray.server";
import { saranAsalRuang } from "@/lib/quicktext.server";
import { saranDokterPengirim } from "@/lib/pengirim.server";
import { daftarKontakFaskes } from "@/lib/faskes.server";
import { klinisTerakhirPasien, riwayatBpjsPasien } from "@/lib/bpjs.server";
import { buatOrderLengkap } from "@/lib/order.server";
import {
  buatKolektif,
  muatKolektif,
  tagihkanKolektif,
  tambahPesertaKolektif,
  terbitkanSuratKolektif,
} from "@/lib/kolektif.server";
import {
  ambilUlangSpesimen,
  simpanPenyimpanan,
  simpanSampling,
} from "@/lib/spesimen.server";
import {
  daftarValidasi,
  koreksiHasil,
  laporKritis,
  alarmKritis,
  tanganiKritis,
  muatHasilKerja,
  simpanHasil,
  validasiHasil,
  validasiMassalNormal,
  verifikasiHasil,
} from "@/lib/hasil.server";
import { catatCetak, muatCetak, verifikasiCetak } from "@/lib/cetak.server";
import { muatSurat, terbitkanSurat, verifikasiSurat } from "@/lib/surat.server";
import { simpanPersetujuan } from "@/lib/persetujuan.server";
import { serahkanHasil } from "@/lib/serah.server";
import {
  ambilNomorAntrean,
  daftarAntreanHariIni,
  layarAntrean,
  panggilAntrean,
  ubahStatusAntrean,
} from "@/lib/antrean.server";
import { laporanTat } from "@/lib/tat.server";
import {
  kirimSkm,
  muatKonteksSkm,
  rekapSkm,
  siapkanTautanSkm,
} from "@/lib/skm.server";
import { tandaiSkmMutuFasyankes } from "@/lib/mutufasyankes-skm.server";
import {
  daftarLogWa,
  keluarWa,
  kirimHasilWa,
  mintaPairCodeWa,
  muatPengaturanWa,
  simpanPengaturanWa,
  tesKirimWa,
} from "@/lib/whatsapp.server";
import {
  kunciLotQc,
  statusQcHariIni,
  selesaikanTindakan,
  simpanBahanQc,
  simpanQcHarian,
  simpanQcKualitatif,
  simpanTindakan,
} from "@/lib/qc.server";
import {
  simpanBanding,
  simpanEqa,
  simpanVerifikasiMetode,
} from "@/lib/pme.server";
import {
  dasborMutu,
  hitungIndikator,
  rekapAkreditasi,
  ringkasanPeriode,
  simpanIndikator,
  simpanNilaiIndikator,
} from "@/lib/mutu.server";
import { perbaruiInsiden, simpanInsiden } from "@/lib/insiden.server";
import { simpanRisiko } from "@/lib/risiko.server";
import { simpanKeluhan } from "@/lib/keluhan.server";
import {
  akuiDokumen,
  daftarBacaDokumen,
  simpanDokumen,
} from "@/lib/dokumen.server";
import { simpanReview } from "@/lib/review.server";
import {
  batalkanKonsul,
  kembalikanKeKonsul,
  simpanKonsul,
  tandaiLabelDicetak,
} from "@/lib/konsul.server";
import { arahkanKeKonsul, simpanKlarifikasi } from "@/lib/klarifikasi.server";
import {
  ajukanPembatalan,
  buatTagihanInstansi,
  catatCetakKwitansi,
  verifikasiKwitansi,
  muatKasir,
  daftarQrisMasuk,
  simpanKalimatQris,
  rekapKas,
  setujuiPembatalan,
  simpanAlasanPembebasan,
  simpanInstansi,
  simpanPembayaran,
  tutupKas,
  ubahTagihanInstansi,
} from "@/lib/kasir.server";
import {
  rekapKlaimBpjs,
  simpanKlaimBpjs,
  ubahKlaimBpjs,
} from "@/lib/klaim-bpjs.server";
import {
  cekPesertaPcare,
  cekPesertaPcareNik,
  daftarLogPcare,
  daftarTindakanPcare,
  lupakanModePcare,
  statusPcare,
} from "@/lib/pcare.server";
import { canManagePcare } from "@/lib/roles";
import {
  cariIhs,
  cariIhsMassal,
  cariLocation,
  cekKoneksi,
  kirimKoreksiHasil,
  kirimOrder,
  muatSatusehat,
  pratinjauFhir,
  simpanPengaturanSatusehat,
  tandaiSalahKirim,
} from "@/lib/satusehat.server";
import {
  daftarkanLocation,
  infoDaftarLocation,
} from "@/lib/satusehat-location.server";
import {
  pratinjauSelesaiKunjungan,
  selesaikanKunjungan,
} from "@/lib/satusehat-kunjungan.server";
import { cekNikSatusehat } from "@/lib/satusehat-mpi.server";
import { cariLoinc } from "@/lib/loinc.server";
import {
  simpanLoincMassal,
  usulkanLoincMassal,
} from "@/lib/loinc-massal.server";
import { pasangKatalogSks } from "@/lib/katalog-sks.server";
import { pasangKatalogNapza } from "@/lib/katalog-napza.server";
import { muatPengaturanSks, simpanItemSks } from "@/lib/surat-sehat.server";
import {
  cekDiagnosticReport,
  perbaruiDiagnosticReport,
  pratinjauPerbaruiDr,
} from "@/lib/satusehat-dr.server";
import {
  bukaReagen,
  pilihanReagen,
  simpanInstrument,
  simpanInstrumentLog,
  simpanReagen,
  simpanSuhu,
  simpanTraining,
  simpanUjiFungsi,
} from "@/lib/fasilitas.server";

export const simpanData = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tabel: z.enum([
        "Staff",
        "Test",
        "Paket",
        "ReferenceRange",
        "CriticalValue",
        "RejectionReason",
        "Patient",
        "Order",
        "OrderItem",
        "Consent",
        "Setting",
        "QuickText",
        "QuickTextField",
      ]),
      aksi: z.enum(["create", "update", "delete"]),
      id: z.string().optional(),
      data: z.any().optional(),
      dasar_perubahan: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    // Pemetaan PCare pada master pemeriksaan hanya boleh diubah admin.
    const me = context.user;
    const adminPcare = me?.role === "admin" || me?.lab_role === "admin";
    if (data?.tabel === "Test" && data?.data && !adminPcare) {
      const sisa = { ...data.data };
      delete sisa.kd_tindakan_pcare;
      delete sisa.mode_kirim_pcare;
      delete sisa.field_mcu_pcare;
      return auditedWrite(context.getBase44(), { ...data, data: sisa });
    }
    if (data?.tabel === "Setting") lupakanModePcare();
    return auditedWrite(context.getBase44(), data);
  });

export const daftarPenggunaFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => daftarPenggunaServer(context.getBase44()));

export const setPeranFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ userId: z.string(), lab_role: z.string() }))
  .handler(async ({ data, context }) =>
    setPeranLaboratorium(context.getBase44(), data),
  );

export const undangPenggunaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      email: z.string().email(),
      lab_role: z.string(),
      full_name: z.string().max(120).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    undangPenggunaServer(context.getBase44(), data),
  );

export const setAkunBersamaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ userId: z.string().min(1), aktif: z.boolean() }))
  .handler(async ({ data, context }) =>
    setAkunBersama(context.getBase44(), data),
  );

// ——— Petugas aktif (akun bersama + PIN) ———

export const daftarPetugasFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => daftarPetugas(context.getBase44()));

export const masukPetugasFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({ staff_id: z.string().min(1).max(80), pin: z.string().max(12) }),
  )
  .handler(async ({ data, context }) =>
    masukPetugas(context.getBase44(), data),
  );

export const statusPinFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ staff_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => statusPin(context.getBase44(), data));

export const aturPinFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({ staff_id: z.string().min(1).max(80), pin: z.string().max(12) }),
  )
  .handler(async ({ data, context }) => aturPin(context.getBase44(), data));

export const hapusPinFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ staff_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => hapusPin(context.getBase44(), data));

export const resetPasswordPenggunaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ userId: z.string() }))
  .handler(async ({ data, context }) =>
    resetPasswordPenggunaServer(context.getBase44(), data),
  );

/** Cari kemungkinan pasien duplikat sebelum membuat data baru. */
export const cariDuplikatFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      nama: z.string().max(160).optional(),
      nik: z.string().max(32).optional(),
      no_rm: z.string().max(32).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    cariPasienMirip(context.getBase44(), data),
  );

/** Cek NIK 16 digit: pasien lama yang sudah terdaftar beserta kunjungan terakhir. */
export const cariPasienNikFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ nik: z.string().min(16).max(20) }))
  .handler(async ({ data, context }) =>
    cariPasienNik(context.getBase44(), data),
  );

/** Cari kode LOINC / Kemenkes dari daftar LOINC Laboratorium SATUSEHAT. */
export const cariLoincFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      q: z.string().max(120),
      spesimen: z.string().max(80).optional(),
      satuan: z.string().max(40).optional(),
    }),
  )
  .handler(async ({ data }) => cariLoinc(data));

/** Usulan LOINC otomatis untuk semua tes aktif (admin/mutu). */
export const usulkanLoincMassalFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => usulkanLoincMassal(context.getBase44()));

/** Simpan kode LOINC hasil pemetaan massal (maks. 100 tes per panggilan). */
export const simpanLoincMassalFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      items: z
        .array(
          z.object({
            id: z.string().min(1),
            loinc_code: z.string().max(20),
            loinc_display: z.string().max(300),
          }),
        )
        .max(100),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanLoincMassal(context.getBase44(), data),
  );

/** Pasang katalog pemeriksaan fisik + Paket Surat Keterangan Sehat (tes yang ada tidak ditimpa). */
export const pasangKatalogSksFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => pasangKatalogSks(context.getBase44()));

/** Pasang panel NAPZA 6 parameter + paketnya (tes yang ada tidak ditimpa). */
export const pasangKatalogNapzaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tarif: z.number().int().min(0).max(100_000_000) }))
  .handler(async ({ data, context }) =>
    pasangKatalogNapza(context.getBase44(), data),
  );

/** Pengaturan surat sehat (dokter/admin/mutu): pemeriksaan fisik & isi Paket SKS. */
export const muatPengaturanSksFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => muatPengaturanSks(context.getBase44()));

export const simpanItemSksFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().max(64).optional(),
      nama: z.string().min(1).max(120),
      tipe_hasil: z.enum(["numerik", "kualitatif"]),
      satuan: z.string().max(30).optional(),
      metode: z.string().max(80).optional(),
      opsi_hasil: z.array(z.string().max(80)).max(20).optional(),
      nilai_bawaan: z.string().max(120).optional(),
      nilai_normal_teks: z.string().max(120).optional(),
      urutan: z.number().int().min(0).max(100000).nullable().optional(),
      dapat_dipesan: z.boolean().optional(),
      di_paket: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanItemSks(context.getBase44(), data),
  );

/** Cek NIK 16 digit ke Master Patient Index SATUSEHAT (baca saja, cache 10 menit). */
export const cekNikSatusehatFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ nik: z.string().regex(/^\d{16}$/) }))
  .handler(async ({ data, context }) =>
    cekNikSatusehat(context.getBase44(), data),
  );

/** Cari pasien lama dengan NIK (16 digit) atau No. Kartu BPJS (13 digit). */
export const cariPasienKunciFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ kunci: z.string().min(1).max(30) }))
  .handler(async ({ data, context }) =>
    cariPasienKunci(context.getBase44(), data),
  );

/** 3 kunjungan terakhir pasien untuk kartu "Pasien lama". */
export const kunjunganPasienFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ patient_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    kunjunganTerakhir(context.getBase44(), data),
  );

/** Cek peserta BPJS lewat NIK 16 digit (bridging PCare, cache 1 hari). */
export const cekPesertaNikFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      nik: z.string().regex(/^\d{16}$/),
      paksa: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    cekPesertaPcareNik(context.getBase44(), data),
  );

/** Admin: rapikan nama (kapital) & alamat semua pasien lama sekaligus. */
export const seragamkanPasienFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const me = context.user;
    if (!(me?.role === "admin" || me?.lab_role === "admin")) {
      throw Object.assign(
        new Error("Hanya admin dapat menyeragamkan data pasien"),
        {
          status: 403,
        },
      );
    }
    return seragamkanPasien(context.getBase44(), { me });
  });

/** Admin: kontak pelanggan yang sering berkunjung, untuk broadcast WhatsApp Business. */
export const kontakBroadcastFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      bulan: z.number().int().min(1).max(24),
      min_kunjungan: z.number().int().min(1).max(100),
      maks: z.number().int().min(1).max(1000),
      hanya_setuju: z.boolean(),
      tanpa_biotek: z.boolean().default(false),
      ekspor: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    const me = context.user;
    if (!(me?.role === "admin" || me?.lab_role === "admin")) {
      throw Object.assign(new Error("Hanya admin dapat mengekspor kontak pasien"), { status: 403 });
    }
    return kontakBroadcast(context.getBase44(), { ...data, me });
  });

/** Rekam medis satu pasien: kunjungan LIS + e-Labkesda. */
export const rekamMedisFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ patient_id: z.string().min(1).max(100) }))
  .handler(async ({ data, context }) => {
    if (!canLihatRekamMedis(context.user)) {
      throw Object.assign(new Error("Anda tidak memiliki akses ke rekam medis"), { status: 403 });
    }
    return rekamMedis(context.getBase44(), data);
  });

const teksLama = z.string().max(500);
const orderLamaSchema = z.object({
  tgl_order: z.string().datetime(),
  tgl_selesai: z.string().datetime().or(z.literal("")),
  umur: teksLama,
  ruangan: teksLama,
  penjamin: teksLama,
  penanggung_jawab: teksLama,
  pemeriksa: teksLama,
  bagian: z.array(teksLama).max(50),
  lab_id: z.string().regex(/^\d{0,20}$/).optional(),
  hasil: z
    .array(
      z.object({
        bagian: teksLama,
        kelompok: teksLama,
        nama: teksLama,
        nilai: z.string().min(1).max(5000),
        abnormal: z.boolean(),
        satuan: teksLama.optional(),
        rujukan: teksLama.optional(),
      }),
    )
    .max(500),
});

/** Admin: impor riwayat e-Labkesda per kelompok pasien; `simpan: false` = uji coba. */
export const imporRiwayatLamaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      simpan: z.boolean(),
      asal: z.enum(["laporan", "backup"]).default("laporan"),
      pasien: z
        .array(
          z.object({
            no_erm: z.string().min(1).max(50),
            nama: z.string().max(200),
            nik: z.string().regex(/^(\d{16})?$/),
            tgl_lahir: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/),
            jenis_kelamin: z.enum(["L", "P", ""]),
            alamat: z.string().max(1000),
            no_hp: z.string().max(20),
            orders: z.array(orderLamaSchema).min(1).max(500),
          }),
        )
        .min(1)
        .max(50),
    }),
  )
  .handler(async ({ data, context }) => {
    const me = context.user;
    if (!(me?.role === "admin" || me?.lab_role === "admin")) {
      throw Object.assign(new Error("Hanya admin dapat mengimpor riwayat lama"), {
        status: 403,
      });
    }
    return imporRiwayatLama(context.getBase44(), { ...data, me });
  });

/** Nama jalan/kampung unik di satu desa untuk saran pengisian alamat. */
export const saranJalanFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ desa_kode: z.string().min(1).max(20) }))
  .handler(async ({ data, context }) =>
    saranJalanDesa(context.getBase44(), data),
  );

/** Cari pasien lama untuk menyalin alamat & no. HP (pasien satu keluarga). */
export const cariPasienKontakFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ q: z.string().min(2).max(80) }))
  .handler(async ({ data, context }) =>
    cariPasienKontak(context.getBase44(), data),
  );

/** Daftar/cari pasien langsung di database (menjangkau seluruh data meski > 500 pasien). */
export const cariPasienFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      q: z.string().max(80).optional(),
      limit: z.number().int().min(1).max(500).optional(),
      ringkas: z.boolean().optional(),
    })
  )
  .handler(async ({ data, context }) => cariPasien(context.getBase44(), data));

const ItemOrder = z.object({
  test_kode: z.string().min(1),
  test_nama: z.string().min(1),
  paket_kode: z.string().max(40).optional(),
  paket_id: z.string().max(80).optional(),
  paket_nama: z.string().max(160).optional(),
  bagian: z.string().max(80).optional(),
  jenis_spesimen: z.string().max(80).optional(),
  volume_spesimen: z.string().max(60).optional(),
});

const DataOrder = z.object({
  patient_id: z.string().max(80).optional(),
  no_rm: z.string().max(40).optional(),
  nama_pasien: z.string().max(160).optional(),
  tgl_lahir: z.string().max(20).optional(),
  jenis_kelamin: z.enum(["L", "P"]).optional(),
  status_perkawinan: z
    .enum(["belum_kawin", "kawin", "cerai_hidup", "cerai_mati", ""])
    .optional(),
  sumber_permintaan: z.enum(["pengantar_luar", "konsul_dokter_jaga", "aps"]),
  aps_pernyataan: z.boolean().optional(),
  tujuan_surat: z
    .array(z.enum(["bebas_narkoba", "sehat_jasmani"]))
    .max(2)
    .optional(),
  keperluan_surat: z.string().trim().max(200).optional(),
  penjamin: z.enum(["umum", "bpjs", "fktp_mitra"]).optional(),
  fktp_mitra_id: z.string().max(80).optional(),
  fktp_mitra_nama: z.string().max(200).optional(),
  no_rujukan: z.string().max(60).optional(),
  no_kartu_bpjs: z.string().max(30).optional(),
  jenis_layanan_bpjs: z.enum(["prolanis_prb", "skrining", ""]).optional(),
  pcare_cek_status: z
    .enum(["belum_dicek", "aktif", "tidak_aktif", "gagal"])
    .optional(),
  pcare_cek_waktu: z.string().max(40).optional(),
  pcare_faskes_terdaftar: z.string().max(200).optional(),
  asal_perujuk: z.string().max(40).optional(),
  nama_faskes_perujuk: z.string().max(200).optional(),
  dokter_pengirim: z.string().max(160).optional(),
  nomor_surat: z.string().max(80).optional(),
  tanggal_surat: z.string().max(20).optional(),
  surat_pengantar: z.string().max(400).optional(),
  surat_pengantar_nama: z.string().max(160).optional(),
  pengantar_klarifikasi: z.boolean().optional(),
  catatan_klarifikasi: z.string().max(600).optional(),
  diagnosis_klinis: z.string().max(600).optional(),
  diagnosis_icd10_kode: z.string().max(20).optional(),
  diagnosis_icd10_display: z.string().max(200).optional(),
  diagnosis_disetujui_oleh: z.string().max(160).optional(),
  obat_dikonsumsi: z.string().max(400).optional(),
  lama_konsumsi_obat: z.string().max(120).optional(),
  pengirim_nama: z.string().max(160).optional(),
  pengirim_telp: z.string().max(40).optional(),
  dokter_pj_staff_id: z.string().max(80).optional(),
  asal_ruang: z.string().max(160).optional(),
  lokasi_pengambilan: z.string().max(160).optional(),
  prioritas: z.enum(["rutin", "cito"]),
  info_tambahan: z.string().max(1000).optional(),
});

/** Pasien baru yang dibuat saat order disimpan (NIK sama tidak diduplikasi). */
const DataPasienBaru = z.object({
  nama: z.string().min(1).max(160),
  tgl_lahir: z.string().min(10).max(20),
  jenis_kelamin: z.enum(["L", "P"]),
  nik: z.string().max(20).optional(),
  no_kartu_bpjs: z.string().max(30).optional(),
  status_perkawinan: z.string().max(20).optional(),
  alamat: z.string().max(500).optional(),
  alamat_jalan: z.string().max(300).optional(),
  rt: z.string().max(5).optional(),
  rw: z.string().max(5).optional(),
  provinsi_kode: z.string().max(20).optional(),
  provinsi: z.string().max(120).optional(),
  kabupaten_kode: z.string().max(20).optional(),
  kabupaten: z.string().max(120).optional(),
  kecamatan_kode: z.string().max(20).optional(),
  kecamatan: z.string().max(120).optional(),
  desa_kode: z.string().max(20).optional(),
  desa: z.string().max(120).optional(),
  domisili_sama: z.boolean().optional(),
  domisili_alamat: z.string().max(500).optional(),
  domisili_alamat_jalan: z.string().max(300).optional(),
  domisili_rt: z.string().max(5).optional(),
  domisili_rw: z.string().max(5).optional(),
  domisili_provinsi_kode: z.string().max(20).optional(),
  domisili_provinsi: z.string().max(120).optional(),
  domisili_kabupaten_kode: z.string().max(20).optional(),
  domisili_kabupaten: z.string().max(120).optional(),
  domisili_kecamatan_kode: z.string().max(20).optional(),
  domisili_kecamatan: z.string().max(120).optional(),
  domisili_desa_kode: z.string().max(20).optional(),
  domisili_desa: z.string().max(120).optional(),
  no_hp: z.string().max(30).optional(),
});

/** Simpan order baru beserta item pemeriksaannya. */
export const buatOrderFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order: DataOrder,
      pasien_baru: DataPasienBaru.optional(),
      items: z.array(ItemOrder).max(60),
      sampel_luar: z
        .object({
          waktu_ambil: z.string().max(40).optional(),
          pengambil_nama: z.string().max(160).optional(),
        })
        .optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    buatOrderLengkap(context.getBase44(), data),
  );

/** Saran isian asal ruang: master instansi aktif + faskes perujuk tersering. */
export const saranAsalRuangFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => saranAsalRuang(context.getBase44()));

/** Riwayat pemeriksaan BPJS pasien untuk peringatan frekuensi klaim non kapitasi. */
export const riwayatBpjsFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ patient_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    riwayatBpjsPasien(context.getBase44(), data),
  );

/** Diagnosis & obat dari order terakhir pasien (isi awal order Prolanis). */
export const klinisTerakhirFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ patient_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) =>
    klinisTerakhirPasien(context.getBase44(), data),
  );

/** Nomor telepon terbaru faskes perujuk (hasil koreksi petugas menimpa daftar Maps). */
export const daftarKontakFaskesFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => daftarKontakFaskes(context.getBase44()));

/** Saran nama dokter pengirim dari riwayat order faskes perujuk yang sama. */
export const saranDokterPengirimFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ faskes: z.string().min(2).max(200) }))
  .handler(async ({ data, context }) =>
    saranDokterPengirim(context.getBase44(), data),
  );

// ——— Spesimen: sampling, penerimaan, ambil ulang, penyimpanan ———

const IdentitasSampling = z.enum(["nama", "tgl_lahir", "nik", "alamat"]);

/** Simpan sampling — minimal 2 identitas disebutkan pasien; status per tabung. */
export const simpanSamplingFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      identitas_dicek: z
        .array(IdentitasSampling)
        .min(2, "Cocokkan minimal 2 identitas pasien")
        .max(4)
        .refine((a) => new Set(a).size === a.length, "Identitas ganda"),
      lokasi_ambil: z.string().max(160).optional(),
      volume: z.record(z.string(), z.string().max(60)).optional(),
      tabung: z
        .record(
          z.string(),
          z.object({
            status: z.enum(["terambil", "gagal", "ditunda"]),
            alasan: z.string().max(300).optional(),
          }),
        )
        .optional(),
      puasa: z
        .object({
          status: z.enum(["ya", "tidak", ""]).optional(),
          jam: z.number().min(0).max(72).nullable().optional(),
        })
        .optional(),
      menit_lalu: z.number().int().min(0).max(60).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanSampling(context.getBase44(), data),
  );

export const ambilUlangFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    ambilUlangSpesimen(context.getBase44(), data),
  );

export const simpanPenyimpananFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1),
      lokasi_simpan: z.string().min(1).max(160),
      rencana_buang: z.string().min(1).max(20),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanPenyimpanan(context.getBase44(), data),
  );

// ——— Hasil pemeriksaan: input, verifikasi, validasi, koreksi, lapor kritis ———

const NilaiHasil = z.union([z.number(), z.string()]).nullable().optional();

export const muatHasilKerjaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    muatHasilKerja(context.getBase44(), data),
  );

export const simpanHasilFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      hasil: z
        .array(
          z.object({
            order_item_id: z.string().min(1),
            nilai_angka: NilaiHasil,
            nilai_teks: z.string().max(120).optional(),
            catatan: z.string().max(500).optional(),
            alat: z.string().max(120).optional(),
            lot_reagen: z.string().max(120).optional(),
          }),
        )
        .min(1)
        .max(100),
    }),
  )
  .handler(async ({ data, context }) => simpanHasil(context.getBase44(), data));

/** Status QC hari ini per kode tes (cek otomatis sebelum verifikasi; tidak memblokir). */
export const statusQcFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ kodes: z.array(z.string().max(40)).max(200) }))
  .handler(async ({ data, context }) =>
    statusQcHariIni(context.getBase44().asServiceRole, data.kodes),
  );

export const verifikasiHasilFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    verifikasiHasil(context.getBase44(), data),
  );

export const validasiHasilFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    validasiHasil(context.getBase44(), data),
  );

export const validasiMassalNormalFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({ order_ids: z.array(z.string().min(1)).min(1).max(100) }),
  )
  .handler(async ({ data, context }) =>
    validasiMassalNormal(context.getBase44(), data),
  );

export const daftarValidasiFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => daftarValidasi(context.getBase44()));

export const koreksiHasilFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      result_id: z.string().min(1),
      nilai_angka: NilaiHasil,
      nilai_teks: z.string().max(120).optional(),
      catatan: z.string().max(500).optional(),
      alasan: z.string().min(1).max(500),
    }),
  )
  .handler(async ({ data, context }) =>
    koreksiHasil(context.getBase44(), data),
  );

// ——— Cetak hasil, verifikasi publik, serah hasil, laporan TAT ———

/** Persetujuan / penolakan tindakan pengambilan spesimen (informed consent). */
export const simpanPersetujuanFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      id: z.string().max(64).optional(),
      sumber_consent_id: z.string().max(64).optional(),
      status: z.enum(["setuju", "menolak"]).optional(),
      jenis_tindakan_kode: z
        .enum([
          "darah_vena",
          "darah_kapiler",
          "swab",
          "kerokan_kulit",
          "mandiri",
        ])
        .optional(),
      poin_dijelaskan: z
        .array(z.enum(["tujuan", "prosedur", "risiko", "hak_menolak"]))
        .max(4)
        .optional(),
      nama_penandatangan: z.string().max(160).optional(),
      hubungan_dengan_pasien: z.string().max(60).optional(),
      identitas_wali: z.string().max(60).optional(),
      saksi: z.string().max(160).optional(),
      alasan_menolak: z.string().max(300).optional(),
      metode_persetujuan: z.enum(["ttd", "klik"]).optional(),
      tanda_tangan: z.string().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanPersetujuan(context.getBase44(), data),
  );

export const muatCetakFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) => muatCetak(context.getBase44(), data));

export const catatCetakFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      bahasa: z.enum(["id", "en", "dua"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => catatCetak(context.getBase44(), data));

/** Halaman publik verifikasi keaslian — tanpa login, hanya data tersamar.
 *  Kode bisa berasal dari lembar hasil (PrintLog) atau surat keterangan (SuratKeterangan). */
export const verifikasiCetakFn = createServerFn({ method: "GET" })
  .validator(z.object({ kode: z.string().min(6).max(64) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const hasil = await verifikasiCetak(base44, data);
    if (hasil) return hasil;
    const surat = await verifikasiSurat(base44.asServiceRole, data.kode);
    if (surat) return surat;
    return verifikasiKwitansi(base44.asServiceRole, data.kode);
  });

const JENIS_SURAT_ENUM = z.enum([
  "bebas_narkoba",
  "sehat_jasmani",
  "buta_warna",
]);

/** Surat keterangan (bebas narkoba / sehat jasmani / buta warna): pratinjau & kelayakan. */
export const muatSuratFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1), jenis: JENIS_SURAT_ENUM }))
  .handler(async ({ data, context }) => muatSurat(context.getBase44(), data));

/** Surat keterangan: terbitkan / cetak ulang (bernomor, tercatat). */
export const terbitkanSuratFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      jenis: JENIS_SURAT_ENUM,
      keperluan: z
        .string()
        .trim()
        .min(3, "Keperluan surat wajib diisi")
        .max(200),
      penandatangan_staff_id: z.string().max(64).optional(),
      kesimpulan: z.enum(["sehat", "sehat_catatan"]).optional(),
      catatan: z.string().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    terbitkanSurat(context.getBase44(), data),
  );

/* ---------- Pemeriksaan kolektif / MCU instansi ---------- */

const ItemKolektif = ItemOrder.omit({ volume_spesimen: true });

export const buatKolektifFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      nama_kegiatan: z.string().trim().min(3, "Isi nama kegiatan").max(160),
      instansi_id: z.string().min(1, "Pilih instansi").max(80),
      tanggal: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal pemeriksaan"),
      keperluan: z.string().max(200).optional(),
      dokter_pengirim: z
        .string()
        .trim()
        .min(2, "Isi nama penanggung jawab / dokter pengirim")
        .max(160),
      pengirim_telp: z
        .string()
        .trim()
        .min(5, "Isi telepon penanggung jawab")
        .max(40),
      nomor_surat: z.string().max(80).optional(),
      lokasi_pengambilan: z.string().max(160).optional(),
      catatan: z.string().max(1000).optional(),
      items: z
        .array(ItemKolektif)
        .min(1, "Pilih minimal satu pemeriksaan")
        .max(60),
    }),
  )
  .handler(async ({ data, context }) =>
    buatKolektif(context.getBase44(), data),
  );

export const tambahPesertaKolektifFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      kolektif_id: z.string().min(1),
      peserta: z
        .array(
          z.object({
            baris: z.number().int(),
            nama: z.string().trim().min(1).max(160),
            nik: z.string().max(20).optional(),
            tgl_lahir: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            jenis_kelamin: z.enum(["L", "P"]),
            no_hp: z.string().max(30).optional(),
            alamat: z.string().max(500).optional(),
          }),
        )
        .min(1)
        .max(25),
    }),
  )
  .handler(async ({ data, context }) =>
    tambahPesertaKolektif(context.getBase44(), data),
  );

export const muatKolektifFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    muatKolektif(context.getBase44(), data),
  );

export const tagihkanKolektifFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ kolektif_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    tagihkanKolektif(context.getBase44(), data),
  );

export const terbitkanSuratKolektifFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      kolektif_id: z.string().min(1),
      order_ids: z.array(z.string().min(1)).min(1).max(10),
      jenis: z.enum(["bebas_narkoba", "buta_warna"]),
      keperluan: z
        .string()
        .trim()
        .min(3, "Keperluan surat wajib diisi")
        .max(200),
      penandatangan_staff_id: z.string().max(64).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    terbitkanSuratKolektif(context.getBase44(), data),
  );

export const serahkanHasilFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      diserahkan_ke: z.string().min(1).max(160),
      hubungan: z.enum(["pasien_sendiri", "keluarga", "pengirim", "instansi"]),
      identitas_dicek: z
        .array(z.enum(["nama", "tgl_lahir", "no_registrasi", "nik"]))
        .min(1)
        .max(4),
      media: z.enum(["cetak_langsung", "whatsapp", "email", "kurir"]),
      identitas_penerima: z.string().max(60).optional(),
      catatan: z.string().max(500).optional(),
      no_wa_tujuan: z.string().max(30).optional(),
      kirim_wa_sekarang: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    serahkanHasil(context.getBase44(), data),
  );

export const laporanTatFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      from: z.string().min(10).max(10),
      to: z.string().min(10).max(10),
    }),
  )
  .handler(async ({ data, context }) => laporanTat(context.getBase44(), data));

export const alarmKritisFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => alarmKritis(context.getBase44()));

export const tanganiKritisFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ result_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) =>
    tanganiKritis(context.getBase44(), data),
  );

export const laporKritisFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      result_id: z.string().min(1),
      penerima_nama: z.string().min(1).max(160),
      penerima_jabatan: z.string().max(120).optional(),
      media: z.enum(["telepon", "langsung", "whatsapp"]),
      read_back_ok: z.boolean(),
      catatan: z.string().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) => laporKritis(context.getBase44(), data));

// ——— Pemantapan mutu: bahan QC, run harian, QC kualitatif, tindakan perbaikan ———

export const simpanBahanQcFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      nama_bahan: z.string().min(1).max(160),
      produsen: z.string().max(160).optional(),
      level: z.enum(["1", "2", "3"]),
      lot: z.string().min(1).max(80),
      tgl_kedaluwarsa: z.string().max(20).optional().nullable(),
      test_kode: z.string().min(1).max(40),
      alat: z.string().max(120).optional(),
      mean_target: z.number(),
      sd_target: z.number(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanBahanQc(context.getBase44(), data),
  );

export const kunciLotQcFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => kunciLotQc(context.getBase44(), data));

export const simpanQcHarianFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tanggal: z.string().min(10).max(10),
      runs: z
        .array(
          z.object({
            qc_material_id: z.string().min(1),
            nilai: z.union([z.number(), z.string().max(30)]),
            catatan: z.string().max(300).optional(),
          }),
        )
        .min(1)
        .max(150),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanQcHarian(context.getBase44(), data),
  );

export const simpanQcKualitatifFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      test_kode: z.string().min(1).max(40),
      jenis_kontrol: z.enum(["positif", "negatif", "bertingkat"]),
      lot: z.string().max(80).optional(),
      hasil_harapan: z.string().min(1).max(120),
      hasil: z.string().min(1).max(120),
      catatan: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanQcKualitatif(context.getBase44(), data),
  );

export const simpanTindakanFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      sumber: z.enum(["qc", "pme", "keluhan", "insiden", "lainnya"]),
      sumber_id: z.string().max(80).optional(),
      tanggal: z.string().min(10).max(10),
      masalah: z.string().min(1).max(600),
      analisis_penyebab: z.string().max(800).optional(),
      tindakan: z.string().min(1).max(800),
      hasil_verifikasi: z.string().max(600).optional(),
      disetujui_oleh: z.string().max(160).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanTindakan(context.getBase44(), data),
  );

export const selesaikanTindakanFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1),
      hasil_verifikasi: z.string().max(600).optional(),
      disetujui_oleh: z.string().max(160).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    selesaikanTindakan(context.getBase44(), data),
  );

// ——— PME, uji banding alat, verifikasi metode ———

export const simpanEqaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      penyelenggara: z.string().min(1).max(160),
      tahun: z.number(),
      siklus: z.string().min(1).max(80),
      test_kode: z.string().min(1).max(40),
      nilai_lab: z.number().nullable().optional(),
      nilai_target: z.number().nullable().optional(),
      sd_atau_batas: z.number().nullable().optional(),
      kategori: z
        .enum(["memuaskan", "peringatan", "tidak_memuaskan"])
        .optional(),
      manual: z.boolean().optional(),
      tanggal_kirim: z.string().max(20).nullable().optional(),
      batas_kirim: z.string().max(20).nullable().optional(),
      tindak_lanjut: z.string().max(600).optional(),
      berkas_laporan: z.string().max(400).optional(),
      berkas_nama: z.string().max(160).optional(),
    }),
  )
  .handler(async ({ data, context }) => simpanEqa(context.getBase44(), data));

export const simpanBandingFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      test_kode: z.string().min(1).max(40),
      alat_a: z.string().min(1).max(120),
      alat_b: z.string().min(1).max(120),
      tanggal: z.string().min(10).max(10),
      batas_terima: z.number().optional(),
      catatan: z.string().max(600).optional(),
      pasangan_data: z
        .array(z.object({ a: z.number(), b: z.number() }))
        .min(2)
        .max(300),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanBanding(context.getBase44(), data),
  );

export const simpanVerifikasiMetodeFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      test_kode: z.string().min(1).max(40),
      alat: z.string().max(120).optional(),
      tanggal: z.string().min(10).max(10),
      cv_target: z.number(),
      bias_target: z.number(),
      rentang_terverifikasi: z.string().max(160).optional(),
      catatan: z.string().max(600).optional(),
      data_presisi: z.array(z.number()).min(2).max(60),
      data_akurasi: z
        .array(z.object({ target: z.number(), terukur: z.number() }))
        .min(1)
        .max(60),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanVerifikasiMetode(context.getBase44(), data),
  );

// ——— Fasilitas & SDM: alat, reagen, suhu, pelatihan ———

const TglOpsional = z.string().max(20).nullable().optional();

export const simpanInstrumentFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      nama_alat: z.string().min(1).max(160),
      merek: z.string().max(120).optional(),
      tipe: z.string().max(120).optional(),
      no_seri: z.string().max(120).optional(),
      perusahaan_vendor: z.string().max(160).optional(),
      kontak_vendor_teknisi: z.string().max(160).optional(),
      lokasi: z.string().max(160).optional(),
      bagian: z.string().max(80).optional(),
      tgl_diterima: TglOpsional,
      tgl_mulai_pakai: TglOpsional,
      tgl_berhenti: TglOpsional,
      status: z.enum(["aktif", "rusak", "kalibrasi", "tidak_dipakai"]),
      penanggung_jawab_email: z.string().max(160).optional(),
      foto: z.string().max(400).optional(),
      foto_nama: z.string().max(160).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanInstrument(context.getBase44(), data),
  );

export const simpanInstrumentLogFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      instrument_id: z.string().min(1),
      jenis: z.enum([
        "uji_fungsi_harian",
        "pemeliharaan_harian",
        "pemeliharaan_berkala",
        "kalibrasi",
        "perbaikan",
        "validasi",
        "penarikan_vendor",
      ]),
      tanggal: z.string().max(20).optional(),
      uraian: z.string().max(600).optional(),
      hasil: z.enum(["baik", "tidak_baik"]).optional(),
      pihak_luar: z.string().max(160).optional(),
      pihak_luar_kontak: z.string().max(160).optional(),
      sertifikat: z.string().max(400).optional(),
      sertifikat_nama: z.string().max(160).optional(),
      jadwal_berikutnya: TglOpsional,
    }),
  )
  .handler(async ({ data, context }) =>
    simpanInstrumentLog(context.getBase44(), data),
  );

export const simpanUjiFungsiFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tanggal: z.string().min(10).max(10),
      baris: z
        .array(
          z.object({
            instrument_id: z.string().min(1),
            hasil: z.enum(["baik", "tidak_baik"]),
            uraian: z.string().max(600).optional(),
            jadwal_berikutnya: TglOpsional,
          }),
        )
        .min(1)
        .max(200),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanUjiFungsi(context.getBase44(), data),
  );

export const simpanReagenFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      nama: z.string().min(1).max(160),
      jenis: z.enum(["reagen", "kontrol", "kalibrator", "kit", "larutan"]),
      test_kode: z.array(z.string().max(40)).max(60).optional(),
      produsen: z.string().max(160).optional(),
      no_lot: z.string().min(1).max(80),
      kadar: z.string().max(120).optional(),
      syarat_simpan: z.string().max(200).optional(),
      peringatan: z.string().max(200).optional(),
      tgl_terima: TglOpsional,
      tgl_kedaluwarsa: TglOpsional,
      stok: z.number().nullable().optional(),
      satuan_stok: z.string().max(40).optional(),
      verifikasi_lot: z.enum(["belum", "lulus", "gagal"]).optional(),
      catatan_verifikasi: z.string().max(500).optional(),
      status: z.enum(["tersedia", "habis", "kedaluwarsa"]).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanReagen(context.getBase44(), data),
  );

export const bukaReagenFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => bukaReagen(context.getBase44(), data));

export const pilihanReagenFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => pilihanReagen(context.getBase44()));

export const simpanSuhuFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      baris: z
        .array(
          z.object({
            lokasi: z.string().min(1).max(160),
            suhu: z.union([z.number(), z.string().max(20)]),
            kelembaban: z
              .union([z.number(), z.string().max(20)])
              .nullable()
              .optional(),
            tindakan: z.string().max(600).optional(),
          }),
        )
        .min(1)
        .max(30),
    }),
  )
  .handler(async ({ data, context }) => simpanSuhu(context.getBase44(), data));

export const simpanTrainingFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      staff_id: z.string().min(1),
      jenis: z.enum([
        "orientasi",
        "pelatihan_internal",
        "pelatihan_eksternal",
        "seminar",
        "pkb",
      ]),
      judul: z.string().min(1).max(200),
      penyelenggara: z.string().max(160).optional(),
      tanggal_mulai: z.string().max(20).optional(),
      tanggal_selesai: TglOpsional,
      jumlah_jam: z.number().nullable().optional(),
      sertifikat: z.string().max(400).optional(),
      sertifikat_nama: z.string().max(160).optional(),
      catatan: z.string().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanTraining(context.getBase44(), data),
  );

// ——— Mutu & keselamatan: indikator, insiden, risiko, keluhan, dokumen, tinjauan ———

const PeriodeBulan = z
  .string()
  .regex(/^\d{4}-\d{2}$/, "Periode harus berformat YYYY-MM");
const TglBolehKosong = z.string().max(20).nullable().optional();

export const simpanIndikatorFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      kode: z.string().min(1).max(30),
      nama: z.string().min(1).max(200),
      jenis: z.enum(["teknis", "manajemen", "nasional"]),
      definisi: z.string().max(800).optional(),
      numerator: z.string().max(300).optional(),
      denominator: z.string().max(300).optional(),
      target: z.number(),
      arah: z.enum(["tinggi_baik", "rendah_baik"]),
      sumber_otomatis: z.enum([
        "tat",
        "penolakan_spesimen",
        "lapor_kritis",
        "identifikasi",
        "qc_diterima",
        "pme",
        "manual",
      ]),
      frekuensi: z.enum(["bulanan", "triwulan"]),
      aktif: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanIndikator(context.getBase44(), data),
  );

export const hitungNilaiIndikatorFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({ indicator_id: z.string().min(1), periode: PeriodeBulan }),
  )
  .handler(async ({ data, context }) =>
    hitungIndikator(context.getBase44(), data),
  );

export const simpanNilaiIndikatorFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      indicator_id: z.string().min(1),
      periode: PeriodeBulan,
      numerator: z.number().nullable().optional(),
      denominator: z.number().nullable().optional(),
      nilai: z.number(),
      analisis: z.string().max(1500).optional(),
      rencana_tindak_lanjut: z.string().max(1500).optional(),
      sumber: z.enum(["otomatis", "manual"]).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanNilaiIndikator(context.getBase44(), data),
  );

export const dasborMutuFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tahun: z.string().regex(/^\d{4}$/) }))
  .handler(async ({ data, context }) => dasborMutu(context.getBase44(), data));

export const ringkasanPeriodeFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ periode: PeriodeBulan }))
  .handler(async ({ data, context }) =>
    ringkasanPeriode(context.getBase44(), data),
  );

export const rekapAkreditasiFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      modul: z.string().min(2).max(30),
      from: z.string().min(10).max(10),
      to: z.string().min(10).max(10),
    }),
  )
  .handler(async ({ data, context }) =>
    rekapAkreditasi(context.getBase44(), data),
  );

export const simpanInsidenFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      jenis: z.enum(["ktd", "knc", "ktc", "kpc", "sentinel"]),
      tanggal_kejadian: z.string().min(10).max(10),
      lokasi: z.string().min(1).max(200),
      kronologi: z.string().min(1).max(2000),
      tindakan_segera: z.string().max(1000).optional(),
      akibat: z.string().max(1000).optional(),
      dampak: z.number().min(1).max(5),
      kemungkinan: z.number().min(1).max(5),
      anonim: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanInsiden(context.getBase44(), data),
  );

export const perbaruiInsidenFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1),
      status: z.enum(["dilaporkan", "investigasi", "selesai"]),
      hasil_investigasi: z.string().max(2000).optional(),
      rencana_perbaikan: z.string().max(2000).optional(),
      tanggal_selesai: TglBolehKosong,
      petugas_email: z.string().max(160).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    perbaruiInsiden(context.getBase44(), data),
  );

export const simpanRisikoFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      proses: z.enum([
        "pra_analitik",
        "analitik",
        "pasca_analitik",
        "k3",
        "fasilitas",
        "lainnya",
      ]),
      risiko: z.string().min(1).max(600),
      penyebab: z.string().max(800).optional(),
      dampak: z.number().min(1).max(5),
      kemungkinan: z.number().min(1).max(5),
      pengendalian_saat_ini: z.string().max(800).optional(),
      rencana_pengendalian: z.string().max(800).optional(),
      pemilik_risiko: z.string().max(160).optional(),
      tenggat: TglBolehKosong,
      status: z.enum(["terbuka", "dalam_proses", "terpantau", "ditutup"]),
      tanggal_review: TglBolehKosong,
    }),
  )
  .handler(async ({ data, context }) =>
    simpanRisiko(context.getBase44(), data),
  );

export const simpanKeluhanFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      tanggal: z.string().min(10).max(10),
      sumber: z.enum(["pasien", "pengirim", "instansi", "petugas"]),
      saluran: z.enum(["langsung", "telepon", "wa", "kotak_saran", "skm"]),
      isi_keluhan: z.string().min(1).max(2000),
      kategori: z.string().max(160).optional(),
      ditangani_oleh: z.string().max(160).optional(),
      tindak_lanjut: z.string().max(2000).optional(),
      tanggal_selesai: TglBolehKosong,
      status: z.enum(["baru", "diproses", "selesai"]),
      corrective_action_id: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanKeluhan(context.getBase44(), data),
  );

export const simpanDokumenFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      jenis: z.enum([
        "kebijakan",
        "pedoman",
        "panduan",
        "spo",
        "formulir",
        "program_kerja",
      ]),
      judul: z.string().min(1).max(200),
      nomor_dokumen: z.string().min(1).max(80),
      revisi_ke: z.string().max(20).optional(),
      tanggal_terbit: TglBolehKosong,
      tanggal_berlaku: TglBolehKosong,
      tanggal_review_berikut: TglBolehKosong,
      disahkan_oleh: z.string().max(160).optional(),
      unit: z.string().max(160).optional(),
      berkas: z.string().max(400).optional(),
      berkas_nama: z.string().max(160).optional(),
      status: z.enum(["draf", "berlaku", "kedaluwarsa", "dicabut"]),
      dokumen_pengganti: z.string().max(160).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanDokumen(context.getBase44(), data),
  );

export const akuiDokumenFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ document_id: z.string().min(1) }))
  .handler(async ({ data, context }) => akuiDokumen(context.getBase44(), data));

export const daftarBacaDokumenFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ document_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    daftarBacaDokumen(context.getBase44(), data),
  );

export const simpanReviewFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      tanggal: z.string().min(10).max(10),
      periode: PeriodeBulan,
      peserta: z.string().max(600).optional(),
      dipimpin_oleh: z.string().max(160).optional(),
      agenda: z
        .array(
          z.object({
            topik: z.string().max(200),
            ringkasan: z.string().max(2000),
          }),
        )
        .max(30)
        .optional(),
      keputusan: z.string().max(3000).optional(),
      rencana_tindak_lanjut: z.string().max(3000).optional(),
      notulen: z.string().max(400).optional(),
      notulen_nama: z.string().max(160).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanReview(context.getBase44(), data),
  );

// ——— Integrasi SATUSEHAT (tahap persiapan, tanpa kirim data pasien) ———

export const muatSatusehatFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => muatSatusehat(context.getBase44()));

export const simpanSatusehatFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      lingkungan: z.enum(["sandbox", "production"]),
      auth_url: z.string().max(200).optional(),
      fhir_url: z.string().max(200).optional(),
      location_id: z.string().max(120).optional(),
      location_nama: z.string().max(200).optional(),
      izin_production: z.boolean().optional(),
      auto_validasi: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanPengaturanSatusehat(context.getBase44(), data),
  );

export const cekSatusehatFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => cekKoneksi(context.getBase44()));

/** Cari Location organisasi — baca saja, boleh di Production tanpa mengubah saklar. */
export const cariLocationFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => cariLocation(context.getBase44()));

/** Info lingkungan & ID organisasi untuk formulir pendaftaran Location. */
export const infoLocationFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => infoDaftarLocation(context.getBase44()));

const IsianLocation = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(500).optional(),
  status: z.enum(["active", "inactive", "suspended"]),
  mode: z.enum(["instance", "kind"]),
  physical_type_system: z.string().max(200).optional(),
  physical_type_code: z.string().max(40).optional(),
  physical_type_display: z.string().max(120).optional(),
  identifier_system: z.string().max(300).optional(),
  identifier_value: z.string().min(1).max(120),
  address_use: z.enum(["work", "home", "temp", "old", "billing"]).optional(),
  address_line: z.string().max(300).optional(),
  address_city: z.string().max(120).optional(),
  address_postal: z.string().max(20).optional(),
  address_country: z.string().max(10).optional(),
  adm_province: z.string().max(20).optional(),
  adm_city: z.string().max(20).optional(),
  adm_district: z.string().max(20).optional(),
  adm_village: z.string().max(20).optional(),
  adm_rt: z.string().max(10).optional(),
  adm_rw: z.string().max(10).optional(),
  longitude: z.number().nullable().optional(),
  latitude: z.number().nullable().optional(),
  altitude: z.number().nullable().optional(),
});

/** Daftarkan satu Location baru (POST sekali) lalu simpan ID-nya pada Setting. */
export const daftarkanLocationFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({ konfirmasi: z.string().min(1).max(20), isian: IsianLocation }),
  )
  .handler(async ({ data, context }) =>
    daftarkanLocation(context.getBase44(), data),
  );

export const pratinjauSatusehatFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    pratinjauFhir(context.getBase44(), data),
  );

export const cariIhsFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      jenis: z.enum(["patient", "practitioner"]),
      record_id: z.string().min(1),
    }),
  )
  .handler(async ({ data, context }) => cariIhs(context.getBase44(), data));

/** Pencarian IHS massal per 10 NIK — klien memanggil bertahap. */
export const cariIhsMassalFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      jenis: z.enum(["patient", "practitioner"]),
      ids: z.array(z.string().min(1)).min(1).max(10),
    }),
  )
  .handler(async ({ data, context }) =>
    cariIhsMassal(context.getBase44(), data),
  );

export const kirimSatusehatFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      konfirmasi: z.string().min(1).max(40),
      lanjutkan_gagal: z.boolean().optional(),
      batch: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => kirimOrder(context.getBase44(), data));

export const tandaiSalahKirimFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      alasan: z.string().min(5).max(500),
      konfirmasi: z.string().min(1).max(40),
    }),
  )
  .handler(async ({ data, context }) =>
    tandaiSalahKirim(context.getBase44(), data),
  );

export const kirimKoreksiSatusehatFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      konfirmasi: z.string().min(1).max(40),
    }),
  )
  .handler(async ({ data, context }) =>
    kirimKoreksiHasil(context.getBase44(), data),
  );

/** Pratinjau Encounter finished beserta kesiapan dan ketiga waktu aslinya. */
export const pratinjauSelesaiKunjunganFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    pratinjauSelesaiKunjungan(context.getBase44(), data),
  );

/** Pratinjau PUT DiagnosticReport/{id} dengan seluruh Observation tersimpan. */
export const pratinjauPerbaruiDrFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    pratinjauPerbaruiDr(context.getBase44(), data),
  );

/** Cek langsung (GET) DiagnosticReport & Encounter di SATUSEHAT — tanpa POST/PUT. */
export const cekDrFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    cekDiagnosticReport(context.getBase44(), data),
  );

/** PUT DiagnosticReport/{id} agar result mencakup semua Observation — tanpa POST baru. */
export const perbaruiDrFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      konfirmasi: z.string().min(1).max(40),
    }),
  )
  .handler(async ({ data, context }) =>
    perbaruiDiagnosticReport(context.getBase44(), data),
  );

/** PUT Encounter/{id} berstatus finished — kunjungan selesai. */
export const selesaikanKunjunganFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      konfirmasi: z.string().min(1).max(40),
    }),
  )
  .handler(async ({ data, context }) =>
    selesaikanKunjungan(context.getBase44(), data),
  );

// ——— Konsultasi dokter (order tanpa surat pengantar) ———

/** Label hasil konsultasi sudah dicetak pendaftaran. */
export const tandaiLabelDicetakFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    tandaiLabelDicetak(context.getBase44(), data),
  );

/** Validasi konsul: anamnesis + diagnosis + pemeriksaan, lalu kirim ke pendaftaran. */
export const simpanKonsulFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      anamnesis: z.string().max(2000).optional(),
      diagnosis_klinis: z.string().min(1).max(600),
      diagnosis_icd10_kode: z.string().max(20).optional(),
      diagnosis_icd10_display: z.string().max(200).optional(),
      items: z.array(ItemOrder).max(60),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanKonsul(context.getBase44(), data),
  );

/** Batalkan konsul dengan alasan — order menjadi batal. */
export const batalkanKonsulFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      alasan: z.string().min(5).max(500),
    }),
  )
  .handler(async ({ data, context }) =>
    batalkanKonsul(context.getBase44(), data),
  );

/** Petugas mengirim order pengantar kembali ke konsul untuk pemeriksaan tambahan. */
export const kembalikanKonsulFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    kembalikanKeKonsul(context.getBase44(), data),
  );

/** Klarifikasi pengantar: hasil konfirmasi + keterangan klinis yang benar. */
export const simpanKlarifikasiFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      klarifikasi_hasil: z.string().min(1).max(1000),
      diagnosis_klinis: z.string().min(1).max(600),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanKlarifikasi(context.getBase44(), data),
  );

/** Arahkan order pengantar yang belum jelas ke dokter. */
export const arahkanKonsulFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    arahkanKeKonsul(context.getBase44(), data),
  );

// ——— Kasir: tagihan, pembayaran, pembatalan, setoran, tagihan instansi ———

export const muatKasirFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) => muatKasir(context.getBase44(), data));

export const daftarQrisMasukFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tanggal: z.string().max(10).optional() }))
  .handler(async ({ data, context }) =>
    daftarQrisMasuk(context.getBase44(), data),
  );

export const simpanKalimatQrisFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ kalimat: z.string().max(300) }))
  .handler(async ({ data, context }) =>
    simpanKalimatQris(context.getBase44(), data),
  );

export const simpanPembayaranFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      jenis_bayar: z.enum(["bayar_langsung", "dibebaskan", "tagihan_instansi"]),
      metode: z.enum(["tunai", "qris", "transfer"]).optional(),
      jumlah_diterima: z.number().nullable().optional(),
      no_referensi: z.string().max(120).optional(),
      bukti_bayar: z.string().max(400).optional(),
      bukti_bayar_nama: z.string().max(160).optional(),
      alasan_pembebasan_id: z.string().max(80).optional(),
      keterangan_bebas: z.string().max(500).optional(),
      pemberi_persetujuan: z.string().max(160).optional(),
      instansi_id: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanPembayaran(context.getBase44(), data),
  );

export const ajukanPembatalanFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      payment_id: z.string().min(1),
      alasan: z
        .string()
        .trim()
        .min(10, "Alasan pembatalan minimal 10 karakter")
        .max(500),
      refund: z.number().min(0),
    }),
  )
  .handler(async ({ data, context }) =>
    ajukanPembatalan(context.getBase44(), data),
  );

/** Catat cetak / cetak ulang kwitansi → nomor salinan & token QR verifikasi. */
export const catatCetakKwitansiFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      payment_id: z.string().min(1),
      ukuran: z.enum(["a5", "thermal", "cf_95x11"]).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    catatCetakKwitansi(context.getBase44(), data),
  );

export const setujuiPembatalanFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ payment_id: z.string().min(1), setuju: z.boolean() }))
  .handler(async ({ data, context }) =>
    setujuiPembatalan(context.getBase44(), data),
  );

export const rekapKasFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tanggal: z.string().min(10).max(10),
      kasir_email: z.string().max(160).optional(),
    }),
  )
  .handler(async ({ data, context }) => rekapKas(context.getBase44(), data));

export const tutupKasFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tanggal: z.string().min(10).max(10),
      kasir_email: z.string().max(160).optional(),
      no_sts: z.string().max(120).optional(),
      bukti_setor: z.string().max(400).optional(),
      bukti_setor_nama: z.string().max(160).optional(),
    }),
  )
  .handler(async ({ data, context }) => tutupKas(context.getBase44(), data));

export const simpanAlasanPembebasanFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      nama: z.string().min(1).max(200),
      keterangan: z.string().max(500).optional(),
      aktif: z.boolean().optional(),
      urutan: z.number().nullable().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanAlasanPembebasan(context.getBase44(), data),
  );

export const simpanInstansiFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      nama: z.string().min(1).max(200),
      alamat: z.string().max(500).optional(),
      kontak: z.string().max(160).optional(),
      no_pks: z.string().max(120).optional(),
      jenis: z.enum(["umum", "fktp_mitra"]).optional(),
      kode_faskes: z.string().max(40).optional(),
      tes_dicover: z.array(z.string().max(40)).max(200).optional(),
      aktif: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanInstansi(context.getBase44(), data),
  );

export const buatTagihanInstansiFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      instansi_id: z.string().min(1),
      periode: z.string().regex(/^\d{4}-\d{2}$/),
    }),
  )
  .handler(async ({ data, context }) =>
    buatTagihanInstansi(context.getBase44(), data),
  );

export const ubahTagihanInstansiFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1),
      status: z.enum(["draf", "terkirim", "lunas"]),
      tanggal_kirim: z.string().max(20).optional(),
      tanggal_bayar: z.string().max(20).optional(),
      metode: z.enum(["tunai", "qris", "transfer"]).optional(),
      no_referensi: z.string().max(120).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    ubahTagihanInstansi(context.getBase44(), data),
  );

// ——— Rekap klaim BPJS non kapitasi (BPJS KC Karawang) ———

const JenisKlaim = z.enum(["prolanis_prb", "skrining", "semua"]);

/** Rincian + rekap klaim satu bulan pelayanan beserta cek frekuensi. */
export const rekapKlaimBpjsFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ periode: PeriodeBulan, jenis_layanan: JenisKlaim }))
  .handler(async ({ data, context }) =>
    rekapKlaimBpjs(context.getBase44(), data),
  );

/** Simpan snapshot rekap (draf) ke entitas KlaimBpjs. */
export const simpanKlaimBpjsFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      periode: PeriodeBulan,
      jenis_layanan: JenisKlaim,
      jumlah_pasien: z.number(),
      jumlah_pemeriksaan: z.number(),
      total: z.number(),
      catatan: z.string().max(1000).optional(),
      rincian: z.array(z.any()).max(3000),
      rekap: z.array(z.any()).max(500),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanKlaimBpjs(context.getBase44(), data),
  );

/** Ubah status klaim (draf/diajukan/dibayar), nomor FPK, tanggal ajuan, catatan. */
export const ubahKlaimBpjsFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1),
      status: z.enum(["draf", "diajukan", "dibayar"]),
      nomor_fpk: z.string().max(120).optional(),
      tanggal_ajukan: z.string().max(20).optional(),
      catatan: z.string().max(1000).optional(),
      nominal_layak: z.number().nullable().optional(),
      tanggal_surat: z.string().max(20).optional(),
      nomor_surat_pernyataan: z.string().max(120).optional(),
      nomor_kuitansi: z.string().max(120).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    ubahKlaimBpjs(context.getBase44(), data),
  );

// ——— Bridging PCare (BPJS Kesehatan) ———

/** Cek peserta BPJS 13 digit (cache 1 hari; `paksa` untuk memanggil ulang). */
export const cekPesertaPcareFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      no_kartu: z.string().regex(/^\d{13}$/, "Nomor kartu harus 13 digit"),
      paksa: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    cekPesertaPcare(context.getBase44(), data),
  );

/** Status konfigurasi Bridging PCare (tanpa nilai secret) — admin. */
export const statusPcareFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    if (!canManagePcare(context.user)) {
      throw Object.assign(
        new Error("Hanya admin yang boleh melihat konfigurasi PCare"),
        {
          status: 403,
        },
      );
    }
    return statusPcare(context.getBase44());
  });

/** Log panggilan PCare — admin. */
export const logPcareFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      from: z.string().max(10).optional(),
      to: z.string().max(10).optional(),
      status: z.enum(["all", "ok", "gagal"]).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    daftarLogPcare(context.getBase44(), data),
  );

/** Referensi tindakan PCare (katalog kdTkp) untuk mengisi kode tindakan master tes — admin. */
export const referensiTindakanPcareFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      start: z.number().min(0).max(10000).optional(),
      limit: z.number().min(1).max(200).optional(),
      kd_tkp: z.string().max(10).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    daftarTindakanPcare(context.getBase44(), data),
  );

/** Antrean pendaftaran — kiosk ambil nomor (tanpa login, memakai kunci perangkat). */
const kunciPerangkat = z.object({ kunci: z.string().min(1).max(200) });

export const ambilNomorAntreanFn = createServerFn({ method: "POST" })
  .validator(kunciPerangkat)
  .handler(async ({ data, context }) =>
    ambilNomorAntrean(context.getBase44(), data),
  );

/** Antrean pendaftaran — layar TV ruang tunggu (tanpa login, memakai kunci perangkat). */
export const layarAntreanFn = createServerFn({ method: "POST" })
  .validator(kunciPerangkat)
  .handler(async ({ data, context }) =>
    layarAntrean(context.getBase44(), data),
  );

/** Antrean pendaftaran — daftar hari ini untuk petugas. */
export const daftarAntreanFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) =>
    daftarAntreanHariIni(context.getBase44(), context.user),
  );

/** Antrean pendaftaran — panggil berikutnya / panggil ulang nomor tertentu. */
export const panggilAntreanFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      loket: z.string().trim().min(1).max(30),
      id: z.string().max(64).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    panggilAntrean(context.getBase44(), context.user, data),
  );

/** Antrean pendaftaran — selesai / lewati / kembalikan ke antrean. */
export const ubahStatusAntreanFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1).max(64),
      status: z.enum(["selesai", "lewat", "menunggu"]),
    }),
  )
  .handler(async ({ data, context }) =>
    ubahStatusAntrean(context.getBase44(), context.user, data),
  );

// ——— Survei Kepuasan Masyarakat (SKM — Permenpan RB No. 14 Tahun 2017) ———

/** Muat konteks halaman publik /skm (tanpa login, data kunjungan tersamar bila ada kode). */
export const muatKonteksSkmFn = createServerFn({ method: "GET" })
  .validator(z.object({ kode: z.string().max(64).optional() }))
  .handler(async ({ data, context }) =>
    muatKonteksSkm(context.getBase44(), data),
  );

const SkorLikert = z.number().int().min(1).max(4);

/** Kirim jawaban e-survei SKM dari halaman publik /skm (tanpa login). */
export const kirimSkmFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      kode: z.string().max(64).optional(),
      sumber: z.enum(["wa", "verifikasi", "kiosk", "qr_umum"]).optional(),
      jenis_kelamin: z.enum(["L", "P"]),
      usia: z.number().int().min(5).max(120),
      pendidikan: z.enum(["SD", "SMP", "SMA", "DIII", "S1", "S2", "S3"]),
      pekerjaan: z.enum([
        "PNS",
        "TNI",
        "POLRI",
        "SWASTA",
        "WIRAUSAHA",
        "LAINNYA",
      ]),
      pekerjaan_lainnya: z.string().max(80).optional(),
      jenis_layanan: z.string().max(140).optional(),
      u1: SkorLikert,
      u2: SkorLikert,
      u3: SkorLikert,
      u4: SkorLikert,
      u5: SkorLikert,
      u6: SkorLikert,
      u7: SkorLikert,
      u8: SkorLikert,
      u9: SkorLikert,
      saran: z.string().max(1000).optional(),
    }),
  )
  .handler(async ({ data, context }) => kirimSkm(context.getBase44(), data));

/** Siapkan tautan SKM unik + nomor HP pasien untuk dibagikan lewat WhatsApp. */
export const siapkanTautanSkmFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) =>
    siapkanTautanSkm(context.getBase44(), data),
  );

/** Rekap SKM / IKM dalam rentang tanggal beserta populasi & target Morgan-Krejcie. */
export const rekapSkmFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      from: z.string().min(10).max(10),
      to: z.string().min(10).max(10),
    }),
  )
  .handler(async ({ data, context }) => rekapSkm(context.getBase44(), data));

/** Tandai atau reset status sinkronisasi responden SKM ke Mutu Fasyankes Kemenkes. */
export const tandaiSkmMutuFasyankesFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      reset: z.boolean().optional(),
      items: z
        .array(
          z.object({
            id: z.string().min(1).max(80),
            bulan: z.string().max(10).optional(),
            unit: z.string().max(120).optional(),
            no_responden: z.string().max(60).optional(),
          }),
        )
        .min(1)
        .max(500),
    }),
  )
  .handler(async ({ data, context }) =>
    tandaiSkmMutuFasyankes(context.getBase44(), data),
  );

// ——— Integrasi WhatsApp Gateway (oxidezap/whatsapp-rust) ———

export const muatWhatsappFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => muatPengaturanWa(context.getBase44()));

export const simpanPengaturanWaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      wa_aktif: z.boolean(),
      wa_auto_validasi: z.boolean(),
      wa_auto_serah: z.boolean(),
      wa_kirim_pdf: z.boolean(),
      wa_sertakan_skm: z.boolean(),
      wa_auto_tandai_serah: z.boolean().optional(),
      wa_public_url: z.string().max(240).optional(),
      wa_template_validasi: z.string().max(2000).optional(),
      wa_template_serah: z.string().max(2000).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    simpanPengaturanWa(context.getBase44(), data),
  );

export const mintaPairCodeWaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ phone_number: z.string().min(8).max(30) }))
  .handler(async ({ data, context }) =>
    mintaPairCodeWa(context.getBase44(), data),
  );

export const keluarWaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => keluarWa(context.getBase44()));

export const tesKirimWaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      phone: z.string().min(8).max(30),
      text: z.string().max(1500).optional(),
    }),
  )
  .handler(async ({ data, context }) => tesKirimWa(context.getBase44(), data));

export const kirimHasilWaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1).max(80),
      jenis: z.enum(["hasil_valid", "serah_hasil", "manual"]).optional(),
      phone_override: z.string().max(30).optional(),
      lampiran_pdf: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    kirimHasilWa(context.getBase44(), { ...data, pemicu: "manual" }),
  );

export const daftarLogWaFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({ limit: z.number().int().min(1).max(200).optional() }).optional(),
  )
  .handler(async ({ data, context }) =>
    daftarLogWa(context.getBase44(), data || {}),
  );

/** Pencarian cepat global (Ctrl+K): order (no. lab / nama / no. RM) & pasien. */
export const cariCepatFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ q: z.string().min(2).max(80) }))
  .handler(async ({ data, context }) =>
    cariCepatGlobal(context.getBase44(), data),
  );

/** Sertifikat publik QZ Tray untuk cetak langsung tanpa popup di PC loket. */
export const qzCertFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => infoSertifikatQz());

/** Tandatangani tantangan QZ Tray dengan RSA-SHA512 di server (kunci privat tetap di server). */
export const qzSignFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ toSign: z.string().min(1).max(4096) }))
  .handler(async ({ data }) => tandatanganiQz(data));

/** Admin: buat ulang sertifikat QZ Tray baru (10 tahun). */
export const qzBuatUlangSertifikatFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => buatUlangSertifikatQz(context.getBase44()));
