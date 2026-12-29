// Pembuatan order lengkap (order + item pemeriksaan) dalam satu operasi.
import { auditedBulkCreate, auditedWrite } from "@/lib/lab.server";
import { buatSpesimenOrder } from "@/lib/spesimen.server";
import { denganKunci, denganTransaksi, nomorLab } from "@/lib/nomor.server";
import { tanggalJakarta, usiaTeks } from "@/lib/waktu";
import { statusSetelahTerdaftar } from "@/lib/order-status";
import { catatKontakFaskes } from "@/lib/faskes.server";
import { pastikanPasien } from "@/lib/pasien.server";
import { kirimPendaftaranKunjungan } from "@/lib/pcare-bridging.server";
import { PENGIRIM_APS } from "@/lib/konsul";
import {
  keteranganSurat,
  labelTujuanSurat,
  suratTanpaTes,
  wajibTanyaObat,
} from "@/lib/tujuan-surat";

const WAJIB_PENGANTAR = [
  ["asal_perujuk", "asal perujuk"],
  ["nama_faskes_perujuk", "nama faskes perujuk"],
  ["dokter_pengirim", "nama dokter pengirim"],
  ["pengirim_telp", "telepon pengirim"],
  ["tanggal_surat", "tanggal surat"],
  ["diagnosis_klinis", "keterangan klinis/diagnosis"],
];

export async function buatOrderLengkap(base44, data) {
  const me = await base44.auth.me();
  // Pasien baru, order, pemeriksaan, dan spesimen tersimpan bersama atau batal semua.
  const { id, no_lab, bpjs } = await denganTransaksi(["Order:no_lab", "Patient:no_rm"], () =>
    simpanOrder(base44, me, data)
  );
  if (bpjs === undefined) return { id, no_lab };

  // Order BPJS: pendaftaran & kunjungan dibuat di PCare setelah order benar-benar tersimpan.
  const pcare = bpjs ? await kirimPendaftaranKunjungan(base44, { order_id: id, me }) : null;
  return { id, no_lab, pcare };
}

async function simpanOrder(
  base44,
  me,
  { order: orderAwal, items = [], sampel_luar, pasien_baru }
) {
  const svc = base44.asServiceRole;
  const now = new Date();

  // Pasien baru dibuat di database LIS saat order disimpan (NIK sama dipakai ulang).
  let order = { ...orderAwal };
  if (!String(order.patient_id || "").trim()) {
    if (!pasien_baru) throw new Error("Pasien belum dipilih.");
    const p = await pastikanPasien(base44, { me, data: pasien_baru });
    order = {
      ...order,
      patient_id: p.id,
      no_rm: p.no_rm || "",
      nama_pasien: p.nama || "",
      tgl_lahir: p.tgl_lahir || "",
      jenis_kelamin: p.jenis_kelamin || "",
      status_perkawinan: order.status_perkawinan || p.status_perkawinan || "",
    };
  }

  const konsul = order.sumber_permintaan === "konsul_dokter_jaga";
  const aps = order.sumber_permintaan === "aps";
  const bpjs = order.penjamin === "bpjs";

  if (bpjs && (!String(order.no_kartu_bpjs || "").trim() || !order.jenis_layanan_bpjs)) {
    throw new Error("Order BPJS wajib memuat nomor kartu dan jenis layanan BPJS.");
  }

  // FKTP mitra: nama diambil dari master instansi, bukan dari isian browser.
  if (order.penjamin === "fktp_mitra") {
    const fktp = order.fktp_mitra_id
      ? await svc.entities.Instansi.get(order.fktp_mitra_id).catch(() => null)
      : null;
    if (!fktp || fktp.is_deleted || fktp.aktif === false || fktp.jenis !== "fktp_mitra") {
      throw new Error("Pilih FKTP mitra yang terdaftar di master instansi.");
    }
    order.fktp_mitra_nama = fktp.nama;
    order.no_rujukan = String(order.no_rujukan || "").trim();
  } else {
    order.fktp_mitra_id = "";
    order.fktp_mitra_nama = "";
    order.no_rujukan = "";
  }

  // Permohonan surat, sendiri (APS) atau bersama pemeriksaan lab jalur pengantar/konsultasi.
  const tujuan = [...new Set(order.tujuan_surat || [])];
  order.tujuan_surat = tujuan;
  if (tujuan.length) {
    if (String(order.keperluan_surat || "").trim().length < 3) {
      throw new Error("Isi keperluan surat.");
    }
    if (order.aps_pernyataan !== true) {
      throw new Error("Pemohon belum menyetujui pemeriksaan untuk pembuatan surat.");
    }
    if (wajibTanyaObat(tujuan) && !String(order.obat_dikonsumsi || "").trim()) {
      throw new Error('Isi obat yang dikonsumsi pemohon, atau "Tidak ada".');
    }
    // Jalur konsultasi: pemeriksaan dipilih dokter setelah order dibuat.
    if (!konsul) {
      const hasil = await svc.entities.Test.filter(
        { kode: { $in: items.map((i) => i.test_kode) }, is_deleted: { $ne: true } },
        { limit: 500 }
      );
      const kurang = suratTanpaTes(tujuan, Array.isArray(hasil) ? hasil : hasil?.items || []);
      if (kurang.length) {
        throw new Error(`Pilih pemeriksaan untuk ${labelTujuanSurat(kurang)}.`);
      }
    }
    // Surat saja: tidak ada diagnosis pengirim, jadi keterangan klinis disusun dari keperluan.
    if (aps) order.diagnosis_klinis = keteranganSurat(tujuan, order.keperluan_surat);
  } else {
    order.keperluan_surat = "";
  }

  if (aps) {
    // APS: tanpa dokter pengirim; alasan pasien & pernyataan meminta sendiri wajib dicatat.
    if (!String(order.diagnosis_klinis || "").trim()) {
      throw new Error("Isi alasan/keperluan pemeriksaan dari pasien (APS).");
    }
    if (order.aps_pernyataan !== true) {
      throw new Error("Pasien belum menyatakan meminta pemeriksaan atas permintaan sendiri.");
    }
    if (!items.length) throw new Error("Pilih minimal satu pemeriksaan yang diminta pasien.");
    order = {
      ...order,
      pengirim_nama: PENGIRIM_APS,
      dokter_pengirim: "",
      asal_perujuk: "",
      nama_faskes_perujuk: "",
      nomor_surat: "",
      tanggal_surat: "",
      surat_pengantar: "",
      surat_pengantar_nama: "",
      pengantar_klarifikasi: false,
    };
  }
  // Pernyataan pasien berlaku untuk APS dan permohonan surat.
  if (aps || tujuan.length) {
    order.aps_pernyataan_waktu = now.toISOString();
    order.aps_pernyataan_oleh = String(me.full_name || "").trim() || me.email;
  } else {
    order.aps_pernyataan = false;
  }

  if (!konsul && !aps) {
    const kurang = WAJIB_PENGANTAR.filter(([k]) => !String(order[k] || "").trim()).map(
      ([, label]) => label
    );
    if (kurang.length) {
      throw new Error(`Lengkapi data surat pengantar: ${kurang.join(", ")}`);
    }
    if (!items.length) {
      throw new Error("Pilih minimal satu pemeriksaan sesuai surat pengantar.");
    }
  }

  const bagian = konsul ? "" : [...new Set(items.map((i) => i.bagian).filter(Boolean))].join(", ");

  // Identitas peminta: jalur pengantar memakai nama dokter pengirim.
  const pengirim_nama =
    String(order.pengirim_nama || "").trim() ||
    String(order.dokter_pengirim || "").trim() ||
    String(order.nama_faskes_perujuk || "").trim();

  const { id, no_lab } = await denganKunci("Order:no_lab", async () => {
    const nomor = await nomorLab(svc, now);
    const created = await auditedWrite(base44, {
      tabel: "Order",
      aksi: "create",
      me,
      data: {
        ...order,
        pengirim_nama,
        no_lab: nomor,
        pendaftar_nama: String(me.full_name || "").trim() || me.email,
        tgl_order: tanggalJakarta(now),
        tgl_permintaan: now.toISOString(),
        usia_teks: usiaTeks(order.tgl_lahir, now),
        status: konsul ? "menunggu_konsul" : statusSetelahTerdaftar({ ...order, pengirim_nama }),
        bagian,
        jumlah_tes: konsul ? 0 : items.length,
        // Status bridging PCare awal: order BPJS menunggu dikirim, order umum tidak perlu.
        pcare_status: bpjs ? "belum_dikirim" : "tidak_perlu",
      },
    });
    return { id: created.id, no_lab: nomor };
  });

  if (konsul) return { id, no_lab };

  // Nomor telepon faskes perujuk yang diubah petugas disimpan sebagai nomor terbaru.
  await catatKontakFaskes(base44, {
    me,
    nama: order.nama_faskes_perujuk,
    telp: order.pengirim_telp,
  });

  await auditedBulkCreate(base44, {
    tabel: "OrderItem",
    me,
    items: items.map((item) => ({
      order_id: id,
      no_lab,
      test_kode: item.test_kode,
      test_nama: item.test_nama,
      paket_kode: item.paket_kode || "",
      paket_id: item.paket_id || "",
      paket_nama: item.paket_nama || "",
      bagian: item.bagian || "",
      jenis_spesimen: item.jenis_spesimen || "",
      volume_spesimen: item.volume_spesimen || "",
      status: "menunggu",
    })),
  });

  // Spesimen dibuat otomatis, satu per jenis spesimen (sama dengan pengelompokan label).
  await buatSpesimenOrder(base44, {
    me,
    order: { id, no_lab, lokasi_pengambilan: order.lokasi_pengambilan },
    items,
    sampel_luar,
  });

  return { id, no_lab, bpjs };
}
