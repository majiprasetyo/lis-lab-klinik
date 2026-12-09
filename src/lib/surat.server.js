// Surat keterangan dari order laboratorium (bebas narkoba, sehat jasmani, buta warna):
// data pratinjau, penerbitan bernomor, dan verifikasi publik.
// Kelayakan per jenis ada di evaluasiSurat (src/lib/surat.js).
import { auditedWrite } from "@/lib/lab.server";
import { muatCetak, samarkanNama } from "@/lib/cetak.server";
import {
  evaluasiSurat,
  JENIS_SURAT,
  KESIMPULAN_SEHAT,
  kesimpulanButaWarna,
} from "@/lib/surat";
import { nomorDariFormat } from "@/lib/klaim-dokumen";
import { tanggalJakarta } from "@/lib/waktu";
import { canTerbitkanSurat } from "@/lib/roles";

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

/** Sama dengan adalahDokter di dokter.js (modul itu memuat klien browser). */
function adalahDokter(s) {
  return /^dokter/i.test(String(s?.profesi || "").trim());
}

function konfigurasi(jenis) {
  const k = JENIS_SURAT[jenis];
  if (!k) throw tolak("Jenis surat tidak dikenal.", 400);
  return k;
}

async function suratOrder(svc, order_id, jenis) {
  return daftar(
    await svc.entities.SuratKeterangan.filter(
      { order_id, jenis, is_deleted: { $ne: true } },
      { sort: "-waktu_terbit", limit: 100 }
    )
  );
}

/** Data pratinjau surat: lembar hasil + kelayakan + riwayat surat jenis ini pada order. */
export async function muatSurat(base44, { order_id, jenis }) {
  konfigurasi(jenis);
  const data = await muatCetak(base44, { order_id });
  const svc = base44.asServiceRole;
  const riwayat = await suratOrder(svc, order_id, jenis);
  const evaluasi = evaluasiSurat(data, jenis);
  const dokterPj = data.order.dokter_pj_staff_id
    ? await svc.entities.Staff.get(data.order.dokter_pj_staff_id).catch(() => null)
    : null;

  return {
    ...data,
    jenis,
    evaluasi: { layak: evaluasi.layak, adaPanel: evaluasi.adaPanel, alasan: evaluasi.alasan },
    riwayatSurat: riwayat,
    dokterPj: dokterPj
      ? { id: dokterPj.id, nama: dokterPj.nama, keterangan: keteranganStaff(dokterPj) }
      : null,
  };
}

/** Nomor urut berikutnya per jenis surat dalam tahun berjalan (zona Jakarta). */
async function nomorBaru(svc, jenis, setting, now) {
  const k = konfigurasi(jenis);
  const tgl = tanggalJakarta(now); // YYYY-MM-DD
  const tahun = Number(tgl.slice(0, 4));
  const terakhir = daftar(
    await svc.entities.SuratKeterangan.filter(
      { jenis, tahun, is_deleted: { $ne: true } },
      { sort: "-urut", limit: 1 }
    )
  )[0];
  const urut = (Number(terakhir?.urut) || 0) + 1;
  const nomor = nomorDariFormat(setting?.[k.kunciFormat] || k.formatBawaan, {
    urut: String(urut).padStart(3, "0"),
    periode: tgl.slice(0, 7),
  });
  return { tahun, urut, nomor };
}

/** Kesimpulan yang tercetak, sesuai jenis surat. */
function susunKesimpulan(jenis, panel, kesimpulan) {
  if (jenis === "bebas_narkoba") return "TIDAK TERINDIKASI MENGGUNAKAN NARKOBA / NAPZA";
  if (jenis === "buta_warna") return kesimpulanButaWarna(panel);
  const pilihan = KESIMPULAN_SEHAT.find(([v]) => v === kesimpulan);
  if (!pilihan) throw tolak("Pilih kesimpulan pemeriksaan kesehatan.", 400);
  return pilihan[0] === "sehat" ? "SEHAT JASMANI" : "SEHAT JASMANI DENGAN CATATAN";
}

/**
 * Terbitkan (atau cetak ulang) surat. Satu order = satu nomor per jenis surat;
 * cetak ulang memakai nomor yang sama dengan token verifikasi baru.
 */
export async function terbitkanSurat(
  base44,
  { order_id, jenis, keperluan, penandatangan_staff_id, kesimpulan, catatan }
) {
  const k = konfigurasi(jenis);
  const me = await base44.auth.me();
  if (!me) throw tolak("Anda harus masuk terlebih dahulu.");
  if (!canTerbitkanSurat(me, jenis)) {
    throw tolak(`Peran Anda tidak berwenang menerbitkan ${k.judul.toLowerCase()}.`);
  }
  const svc = base44.asServiceRole;

  const data = await muatCetak(base44, { order_id });
  const evaluasi = evaluasiSurat(data, jenis);
  if (!evaluasi.layak) {
    throw tolak(`Surat tidak dapat diterbitkan: ${evaluasi.alasan.join(" ")}`, 400);
  }

  let ttd = null;
  if (penandatangan_staff_id) {
    ttd = await svc.entities.Staff.get(penandatangan_staff_id).catch(() => null);
    if (!ttd || ttd.is_deleted) throw tolak("Penandatangan tidak ditemukan.", 400);
  }
  if (k.hanyaDokter && !adalahDokter(ttd)) {
    throw tolak("Surat keterangan sehat harus ditandatangani dokter pemeriksa.", 400);
  }
  const penandatangan_nama = ttd?.nama || data.setting?.nama_pimpinan || "";
  if (!penandatangan_nama) {
    throw tolak("Pilih dokter penandatangan, atau isi nama pimpinan di Pengaturan laboratorium.", 400);
  }
  const penandatangan_keterangan = ttd
    ? keteranganStaff(ttd)
    : data.setting?.jabatan_pimpinan || "Pimpinan Laboratorium";

  const teksKesimpulan = susunKesimpulan(jenis, evaluasi.panel, kesimpulan);
  const teksCatatan = String(catatan || "").trim();
  if (jenis === "sehat_jasmani" && kesimpulan === "sehat_catatan" && !teksCatatan) {
    throw tolak("Isi catatan dokter untuk kesimpulan sehat dengan catatan.", 400);
  }

  const riwayat = await suratOrder(svc, order_id, jenis);
  const now = new Date();
  const { tahun, urut, nomor } = riwayat[0]
    ? { tahun: riwayat[0].tahun, urut: riwayat[0].urut, nomor: riwayat[0].nomor_surat }
    : await nomorBaru(svc, jenis, data.setting, now);

  const tanggal_pemeriksaan =
    evaluasi.panel
      .map((it) => it.hasil?.waktu_validasi)
      .filter(Boolean)
      .sort()
      .pop() || "";

  const rekaman = {
    jenis,
    nomor_surat: nomor,
    tahun,
    urut,
    order_id,
    no_lab: data.order.no_lab,
    patient_id: data.order.patient_id || "",
    nama_pasien: data.order.nama_pasien || data.patient?.nama || "",
    keperluan: String(keperluan || "").trim(),
    kesimpulan: teksKesimpulan,
    catatan: jenis === "sehat_jasmani" ? teksCatatan : "",
    tanggal_pemeriksaan,
    parameter: evaluasi.panel.map((it) => ({
      test_kode: it.test_kode,
      test_nama: it.test_nama,
      nilai: it.hasil?.nilai || "",
      satuan: it.hasil?.satuan || "",
      rujukan: it.hasil?.rujukan || "",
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
    dasar_perubahan: `${riwayat.length ? "Cetak ulang" : "Penerbitan"} ${k.singkat} ${nomor}`,
  });

  return rekaman;
}

/** Halaman publik: keaslian surat berdasarkan token (data pasien disamarkan). */
export async function verifikasiSurat(svc, kode) {
  const surat = daftar(
    await svc.entities.SuratKeterangan.filter(
      { token_verifikasi: kode, is_deleted: { $ne: true } },
      { limit: 1 }
    )
  )[0];
  if (!surat) return null;
  const k = JENIS_SURAT[surat.jenis] || JENIS_SURAT.bebas_narkoba;

  // Bila hasil dasar surat dikoreksi setelah surat terbit, tandai agar pemeriksa waspada.
  const revisi = daftar(
    await svc.entities.ResultRevision.filter(
      { order_id: surat.order_id, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  const kodeDasar = new Set((surat.parameter || []).map((p) => p.test_kode));
  const sesudah = revisi.filter(
    (r) => kodeDasar.has(r.test_kode) && r.waktu && String(r.waktu) > String(surat.waktu_terbit || "")
  );

  return {
    jenis: "surat",
    jenis_surat: surat.jenis || "bebas_narkoba",
    judul_surat: k.judul,
    nomor_surat: surat.nomor_surat,
    no_lab: surat.no_lab,
    nama_samaran: samarkanNama(surat.nama_pasien),
    keperluan: surat.keperluan || "",
    penandatangan_nama: surat.penandatangan_nama || "—",
    versi_cetak: surat.versi_cetak || 1,
    waktu_cetak: surat.waktu_terbit || "",
    kesimpulan: surat.kesimpulan || "Tidak terindikasi menggunakan NAPZA (semua parameter negatif)",
    status: sesudah.length ? "revisi" : "asli",
    jumlah_revisi: sesudah.length,
  };
}
