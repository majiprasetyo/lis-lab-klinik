// Surat Keterangan Bebas Narkoba (SKBN): data pratinjau, penerbitan bernomor,
// dan verifikasi publik. Surat hanya terbit bila semua parameter narkoba
// pada order sudah divalidasi dan NEGATIF (lihat evaluasiSkbn).
import { auditedWrite } from "@/lib/lab.server";
import { muatCetak, samarkanNama } from "@/lib/cetak.server";
import { evaluasiSkbn, FORMAT_NOMOR_SKBN_BAWAAN } from "@/lib/surat-narkoba";
import { nomorDariFormat } from "@/lib/klaim-dokumen";
import { tanggalJakarta } from "@/lib/waktu";
import { canTerbitkanSkbn } from "@/lib/roles";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function tolak(pesan, status = 403) {
  return Object.assign(new Error(pesan), { status });
}

function keteranganStaff(s) {
  if (!s) return "";
  return [s.jabatan, s.nip ? `NIP ${s.nip}` : "", s.no_sip ? `SIP ${s.no_sip}` : ""]
    .filter(Boolean)
    .join(" · ");
}

async function suratOrder(svc, order_id) {
  return daftar(
    await svc.entities.SuratKeterangan.filter(
      { order_id, jenis: "bebas_narkoba", is_deleted: { $ne: true } },
      { sort: "-waktu_terbit", limit: 100 }
    )
  );
}

/** Data pratinjau SKBN: lembar hasil + kelayakan + riwayat surat order ini. */
export async function muatSuratNarkoba(base44, { order_id }) {
  const data = await muatCetak(base44, { order_id });
  const svc = base44.asServiceRole;
  const riwayat = await suratOrder(svc, order_id);
  const evaluasi = evaluasiSkbn(data);
  const dokterPj = data.order.dokter_pj_staff_id
    ? await svc.entities.Staff.get(data.order.dokter_pj_staff_id).catch(() => null)
    : null;

  return {
    ...data,
    evaluasi: { layak: evaluasi.layak, adaPanel: evaluasi.adaPanel, alasan: evaluasi.alasan },
    riwayatSurat: riwayat,
    dokterPj: dokterPj
      ? { id: dokterPj.id, nama: dokterPj.nama, keterangan: keteranganStaff(dokterPj) }
      : null,
  };
}

/** Nomor urut SKBN berikutnya dalam tahun berjalan (zona Jakarta). */
async function nomorBaru(svc, setting, now) {
  const tgl = tanggalJakarta(now); // YYYY-MM-DD
  const tahun = Number(tgl.slice(0, 4));
  const terakhir = daftar(
    await svc.entities.SuratKeterangan.filter(
      { jenis: "bebas_narkoba", tahun, is_deleted: { $ne: true } },
      { sort: "-urut", limit: 1 }
    )
  )[0];
  const urut = (Number(terakhir?.urut) || 0) + 1;
  const nomor = nomorDariFormat(setting?.format_nomor_skbn || FORMAT_NOMOR_SKBN_BAWAAN, {
    urut: String(urut).padStart(3, "0"),
    periode: tgl.slice(0, 7),
  });
  return { tahun, urut, nomor };
}

/**
 * Terbitkan (atau cetak ulang) SKBN. Satu order = satu nomor surat; cetak ulang
 * memakai nomor yang sama dengan token verifikasi baru dan versi cetak bertambah.
 */
export async function terbitkanSuratNarkoba(base44, { order_id, keperluan, penandatangan_staff_id }) {
  const me = await base44.auth.me();
  if (!me) throw tolak("Anda harus masuk terlebih dahulu.");
  if (!canTerbitkanSkbn(me)) {
    throw tolak("Peran Anda tidak berwenang menerbitkan Surat Keterangan Bebas Narkoba.");
  }
  const svc = base44.asServiceRole;

  const data = await muatCetak(base44, { order_id });
  const evaluasi = evaluasiSkbn(data);
  if (!evaluasi.layak) {
    throw tolak(`Surat tidak dapat diterbitkan: ${evaluasi.alasan.join(" ")}`, 400);
  }

  let ttd = null;
  if (penandatangan_staff_id) {
    ttd = await svc.entities.Staff.get(penandatangan_staff_id).catch(() => null);
    if (!ttd || ttd.is_deleted) throw tolak("Dokter penandatangan tidak ditemukan.", 400);
  }
  const penandatangan_nama = ttd?.nama || data.setting?.nama_pimpinan || "";
  if (!penandatangan_nama) {
    throw tolak(
      "Pilih dokter penandatangan, atau isi nama pimpinan di Pengaturan laboratorium.",
      400
    );
  }
  const penandatangan_keterangan = ttd
    ? keteranganStaff(ttd)
    : data.setting?.jabatan_pimpinan || "Pimpinan Laboratorium";

  const riwayat = await suratOrder(svc, order_id);
  const now = new Date();
  const { tahun, urut, nomor } = riwayat[0]
    ? { tahun: riwayat[0].tahun, urut: riwayat[0].urut, nomor: riwayat[0].nomor_surat }
    : await nomorBaru(svc, data.setting, now);

  const rekaman = {
    jenis: "bebas_narkoba",
    nomor_surat: nomor,
    tahun,
    urut,
    order_id,
    no_lab: data.order.no_lab,
    patient_id: data.order.patient_id || "",
    nama_pasien: data.order.nama_pasien || data.patient?.nama || "",
    keperluan: String(keperluan || "").trim(),
    parameter: evaluasi.panel.map((it) => ({
      test_kode: it.test_kode,
      test_nama: it.test_nama,
      nilai: it.hasil?.nilai || "",
      metode: it.metode || "",
    })),
    penandatangan_staff_id: ttd?.id || "",
    penandatangan_nama,
    penandatangan_keterangan,
    versi_cetak: riwayat.length + 1,
    token_verifikasi: crypto.randomUUID().replace(/-/g, ""),
    dicetak_oleh_email: me.email,
    waktu_terbit: now.toISOString(),
  };

  await auditedWrite(base44, {
    tabel: "SuratKeterangan",
    aksi: "create",
    me,
    data: rekaman,
    dasar_perubahan: riwayat.length
      ? `Cetak ulang SKBN ${nomor}`
      : `Penerbitan SKBN ${nomor}`,
  });

  return rekaman;
}

/** Halaman publik: keaslian SKBN berdasarkan token (data pasien disamarkan). */
export async function verifikasiSuratNarkoba(svc, kode) {
  const surat = daftar(
    await svc.entities.SuratKeterangan.filter(
      { token_verifikasi: kode, is_deleted: { $ne: true } },
      { limit: 1 }
    )
  )[0];
  if (!surat) return null;

  // Bila ada koreksi hasil setelah surat terbit, tandai agar pemeriksa waspada.
  const revisi = daftar(
    await svc.entities.ResultRevision.filter(
      { order_id: surat.order_id, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  const kodeNarkoba = new Set((surat.parameter || []).map((p) => p.test_kode));
  const sesudah = revisi.filter(
    (r) =>
      kodeNarkoba.has(r.test_kode) &&
      r.waktu &&
      String(r.waktu) > String(surat.waktu_terbit || "")
  );

  return {
    jenis: "skbn",
    nomor_surat: surat.nomor_surat,
    no_lab: surat.no_lab,
    nama_samaran: samarkanNama(surat.nama_pasien),
    keperluan: surat.keperluan || "",
    penandatangan_nama: surat.penandatangan_nama || "—",
    versi_cetak: surat.versi_cetak || 1,
    waktu_cetak: surat.waktu_terbit || "",
    kesimpulan: "Tidak terindikasi menggunakan NAPZA (semua parameter negatif)",
    status: sesudah.length ? "revisi" : "asli",
    jumlah_revisi: sesudah.length,
  };
}
