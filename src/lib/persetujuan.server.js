// Simpan persetujuan / penolakan tindakan pengambilan spesimen (informed consent).
// Petugas yang menjelaskan & waktu diisi dari akun login; teks pernyataan disimpan sebagai
// snapshot agar isi yang ditandatangani tetap dapat dibuktikan walau teks aplikasi berubah.
import { auditedWrite } from "@/lib/lab.server";
import { tanggalJakarta } from "@/lib/waktu";
import {
  POIN_PENJELASAN,
  infoTindakan,
  persetujuanMencakup,
  teksPernyataan,
} from "@/lib/persetujuan";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

async function petugas(svc, me) {
  // Akun bersama: petugas aktif (PIN) yang menjelaskan, bukan pemilik akun komputer.
  if (me.petugas) {
    return {
      petugas_email: me.email,
      petugas_nama: me.petugas.nama,
      petugas_nip: me.petugas.nip || "",
    };
  }
  const st = daftar(
    await svc.entities.Staff.filter(
      { user_email: me.email, is_deleted: { $ne: true } },
      { limit: 1 },
    ),
  )[0];
  const dariUser = String(me.full_name || "").trim();
  return {
    petugas_email: me.email,
    petugas_nama: String(st?.nama || "").trim() || dariUser || me.email,
    petugas_nip: String(st?.nip || "").trim(),
  };
}

export async function simpanPersetujuan(base44, data) {
  const me = await base44.auth.me();
  if (!me) throw Object.assign(new Error("Anda harus masuk terlebih dahulu."), { status: 401 });
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(data.order_id).catch(() => null);
  if (!order) throw Object.assign(new Error("Order tidak ditemukan"), { status: 404 });

  const lama = data.id ? await svc.entities.Consent.get(data.id).catch(() => null) : null;
  if (data.id && (!lama || lama.order_id !== order.id)) {
    throw new Error("Persetujuan yang diubah bukan milik order ini.");
  }
  const waktu = new Date().toISOString();
  const siapa = await petugas(svc, me);

  let isi;
  if (data.sumber_consent_id) {
    // Pakai ulang persetujuan order lain pasien yang sama, pada hari (kunjungan) yang sama.
    const sumber = await svc.entities.Consent.get(data.sumber_consent_id).catch(() => null);
    if (!sumber || sumber.is_deleted) throw new Error("Persetujuan sumber tidak ditemukan.");
    if (!order.patient_id || sumber.patient_id !== order.patient_id) {
      throw new Error("Persetujuan sumber bukan milik pasien yang sama.");
    }
    if ((sumber.status || "setuju") !== "setuju") {
      throw new Error("Persetujuan sumber berisi penolakan, tidak dapat dipakai ulang.");
    }
    if (tanggalJakarta(new Date(sumber.waktu)) !== tanggalJakarta(new Date())) {
      throw new Error("Persetujuan hanya dapat dipakai ulang pada kunjungan hari yang sama.");
    }
    const spesimen = daftar(
      await svc.entities.Specimen.filter({ order_id: order.id }, { limit: 200 }),
    );
    if (!persetujuanMencakup(sumber.jenis_tindakan_kode, spesimen)) {
      throw new Error(
        `Persetujuan sumber untuk "${sumber.jenis_tindakan || "tindakan lain"}" tidak mencakup ` +
          "tindakan order ini. Isi persetujuan baru.",
      );
    }
    isi = {
      status: "setuju",
      jenis_tindakan: sumber.jenis_tindakan,
      jenis_tindakan_kode: sumber.jenis_tindakan_kode || "",
      penjelasan_diberikan: "ya",
      poin_dijelaskan: sumber.poin_dijelaskan || [],
      pernyataan: sumber.pernyataan || [],
      nama_penandatangan: sumber.nama_penandatangan,
      hubungan_dengan_pasien: sumber.hubungan_dengan_pasien,
      identitas_wali: sumber.identitas_wali || "",
      saksi: sumber.saksi || "",
      metode_persetujuan: sumber.metode_persetujuan || "ttd",
      tanda_tangan: sumber.tanda_tangan || "",
      alasan_menolak: "",
      sumber_consent_id: sumber.id,
      waktu: sumber.waktu,
      petugas_email: sumber.petugas_email || "",
      petugas_nama: sumber.petugas_nama || "",
      petugas_nip: sumber.petugas_nip || "",
    };
  } else {
    const status = data.status === "menolak" ? "menolak" : "setuju";
    const tindakan = infoTindakan(data.jenis_tindakan_kode);
    const poin = [...new Set(data.poin_dijelaskan || [])];
    const kurang = POIN_PENJELASAN.filter((p) => !poin.includes(p.kode));
    if (kurang.length) {
      throw new Error(
        `Penjelasan belum lengkap: ${kurang.map((p) => p.label.toLowerCase()).join(", ")}.`,
      );
    }
    const nama = String(data.nama_penandatangan || "").trim();
    if (nama.length < 3) throw new Error("Nama penandatangan wajib diisi.");
    const hubungan = String(data.hubungan_dengan_pasien || "").trim() || "Pasien sendiri";
    const wali = hubungan !== "Pasien sendiri";
    if (wali && String(data.identitas_wali || "").trim().length < 4) {
      throw new Error("Identitas penandatangan (NIK/no. KTP wali) wajib diisi.");
    }
    if (wali && String(data.saksi || "").trim().length < 3) {
      throw new Error("Saksi wajib diisi bila yang menandatangani bukan pasien sendiri.");
    }
    if (status === "menolak" && String(data.alasan_menolak || "").trim().length < 3) {
      throw new Error("Alasan penolakan wajib diisi.");
    }
    // "klik": pasien/wali menekan tombol setuju/menolak di layar, tanpa gambar tanda tangan.
    const metode = data.metode_persetujuan === "klik" ? "klik" : "ttd";
    if (metode === "ttd" && !String(data.tanda_tangan || "").trim())
      throw new Error("Tanda tangan wajib diisi.");
    isi = {
      status,
      jenis_tindakan: tindakan.label,
      jenis_tindakan_kode: tindakan.kode,
      penjelasan_diberikan: "ya",
      poin_dijelaskan: poin,
      pernyataan: teksPernyataan({ kode: tindakan.kode, menolak: status === "menolak", wali }),
      nama_penandatangan: nama,
      hubungan_dengan_pasien: hubungan,
      identitas_wali: wali ? String(data.identitas_wali).trim() : "",
      saksi: String(data.saksi || "").trim(),
      metode_persetujuan: metode,
      tanda_tangan: metode === "ttd" ? String(data.tanda_tangan).trim() : "",
      alasan_menolak: status === "menolak" ? String(data.alasan_menolak).trim() : "",
      sumber_consent_id: "",
      waktu,
      ...siapa,
    };
  }

  const { id } = await auditedWrite(base44, {
    tabel: "Consent",
    aksi: lama ? "update" : "create",
    id: lama?.id,
    me,
    data: { order_id: order.id, no_lab: order.no_lab, patient_id: order.patient_id || "", ...isi },
  });

  // Penolakan: order keluar dari antrean sampling dan tercatat "Sampling ditolak".
  if (isi.status === "menolak") {
    await auditedWrite(base44, {
      tabel: "Order",
      aksi: "update",
      id: order.id,
      me,
      alur_spesimen: true,
      data: {
        sampling_ditolak: true,
        sampling_ditolak_waktu: waktu,
        sampling_ditolak_alasan: isi.alasan_menolak,
        sampling_ditolak_oleh: siapa.petugas_nama,
      },
    });
  } else if (order.sampling_ditolak) {
    await auditedWrite(base44, {
      tabel: "Order",
      aksi: "update",
      id: order.id,
      me,
      alur_spesimen: true,
      data: { sampling_ditolak: false },
    });
  }

  return { id: lama?.id || id, status: isi.status };
}
