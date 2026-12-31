// Impor riwayat pemeriksaan dari aplikasi sebelumnya (e-Labkesda) ke entitas RiwayatLama.
// Sengaja tidak menjadi Order/Result: riwayat lama tidak boleh ikut mengubah nomor lab, kasir,
// laporan, TAT, maupun pengiriman SATUSEHAT. Aman diulang: kunci = No. eRM + waktu order.
import crypto from "node:crypto";
import { auditedWrite, catatAudit, wajibPetugas } from "@/lib/lab.server";
import { denganKunci } from "@/lib/nomor.server";
import { pesanTanggalLahir } from "@/lib/pasien";
import { kunciNama } from "@/lib/riwayat-lama";
import { tanggalJakarta } from "@/lib/waktu";

const AKTIF = { is_deleted: { $ne: true } };
const daftar = (res) => (Array.isArray(res) ? res : res?.items || []);

function sidikIsi(isi) {
  return crypto.createHash("sha256").update(JSON.stringify(isi)).digest("hex").slice(0, 32);
}

/** Pasien LIS untuk satu pasien lama. `status: "periksa"` = jangan disimpan, identitas meragukan. */
export function cocokkanPasien(p, calon) {
  const nama = kunciNama(p.nama);
  if (p.nik) {
    const sama = calon.find((c) => c.nik === p.nik);
    if (sama) {
      const kataSama = kunciNama(sama.nama)
        .split(" ")
        .some((k) => k.length > 2 && nama.split(" ").includes(k));
      if (sama.tgl_lahir !== p.tgl_lahir && !kataSama) {
        return {
          status: "periksa",
          alasan: `NIK sama dengan ${sama.nama} (${sama.no_rm}), tetapi nama & tanggal lahir berbeda`,
        };
      }
      return { status: "cocok_nik", pasien: sama };
    }
  }
  if (!nama || !p.tgl_lahir) {
    return { status: "periksa", alasan: "Nama atau tanggal lahir tidak ada / tidak valid" };
  }
  const salahLahir = pesanTanggalLahir(p.tgl_lahir);
  if (salahLahir) return { status: "periksa", alasan: salahLahir };

  const senama = calon.filter(
    (c) =>
      c.tgl_lahir === p.tgl_lahir &&
      kunciNama(c.nama) === nama &&
      (!c.jenis_kelamin || !p.jenis_kelamin || c.jenis_kelamin === p.jenis_kelamin)
  );
  const cocok = senama.filter((c) => !c.nik || !p.nik);
  if (cocok.length === 1) return { status: "cocok_nama", pasien: cocok[0] };
  if (cocok.length > 1) {
    return {
      status: "periksa",
      alasan: `Ada ${cocok.length} pasien LIS dengan nama & tanggal lahir sama (${cocok
        .map((c) => c.no_rm)
        .join(", ")})`,
    };
  }
  return {
    status: "baru",
    catatan: senama.length
      ? `Nama & tanggal lahir sama dengan ${senama[0].no_rm}, tetapi NIK berbeda`
      : "",
  };
}

const kunciHasil = (h) => `${kunciNama(h.nama)}|${String(h.nilai).replace(/\s+/g, "").toLowerCase()}`;

/**
 * Laporan .xlsx dan backup database memuat kunjungan yang sama, tetapi waktu ordernya bisa berbeda.
 * Dianggap sama bila di hari yang sama dan sedikitnya setengah hasilnya sama persis. Bila keduanya tanpa
 * hasil cukup ada pemeriksaan yang sama; bila hanya satu, waktunya berselisih paling lama 2 menit.
 */
export function kunjunganSama(a, b) {
  const [ta, tb] = [Date.parse(a.tgl_order), Date.parse(b.tgl_order)];
  if (tanggalJakarta(new Date(ta)) !== tanggalJakarta(new Date(tb))) return false;
  const [ha, hb] = [a, b].map((x) => new Set((x.hasil || []).map(kunciHasil)));
  if (!ha.size && !hb.size && (a.bagian || []).some((x) => b.bagian?.includes(x))) return true;
  if (!ha.size || !hb.size) return Math.abs(ta - tb) <= 120000;
  const sama = [...ha].filter((k) => hb.has(k)).length;
  return sama >= Math.min(ha.size, hb.size) / 2;
}

export function imporRiwayatLama(base44, { me, pasien = [], simpan = false, asal = "laporan" } = {}) {
  if (simpan) wajibPetugas(me);
  return denganKunci("RiwayatLama:impor", () => prosesBatch(base44, { me, pasien, simpan, asal }));
}

async function prosesBatch(base44, { me, pasien, simpan, asal }) {
  const svc = base44.asServiceRole;
  const nilaiUnik = (k) => [...new Set(pasien.map((p) => p[k]).filter(Boolean))];

  const calon = daftar(
    await svc.entities.Patient.filter(
      { $or: [{ nik: { $in: nilaiUnik("nik") } }, { tgl_lahir: { $in: nilaiUnik("tgl_lahir") } }], ...AKTIF },
      { limit: 10000 }
    )
  );
  const lama = daftar(
    await svc.entities.RiwayatLama.filter(
      {
        $or: [
          { no_erm: { $in: nilaiUnik("no_erm") } },
          { patient_id: { $in: calon.map((c) => c.id) } },
        ],
        ...AKTIF,
      },
      { limit: 10000 }
    )
  );
  const lamaPerKunci = new Map(lama.map((r) => [r.kunci_impor, r]));
  // Impor ulang tetap memakai pasien yang sama walau NIK/nama pasien itu sudah dikoreksi di LIS.
  const idTertaut = [...new Set(lama.map((r) => r.patient_id))];
  const tertaut = new Map(
    idTertaut.length
      ? daftar(
          await svc.entities.Patient.filter({ id: { $in: idTertaut }, ...AKTIF }, { limit: 10000 })
        ).map((p) => [p.id, p])
      : []
  );

  const idCalon = [...new Set([...calon.map((c) => c.id), ...tertaut.keys()])];
  const orderLis = idCalon.length
    ? daftar(
        await svc.entities.Order.filter(
          { patient_id: { $in: idCalon }, ...AKTIF },
          { limit: 10000, fields: ["patient_id", "elabkesda_id", "tgl_permintaan"] }
        )
      )
    : [];

  const hasil = [];
  const tambah = [];
  const ubah = [];
  for (const p of pasien) {
    const sebelumnya = lama.find((r) => r.no_erm === p.no_erm && tertaut.has(r.patient_id));
    const temu = sebelumnya
      ? { status: "tertaut", pasien: tertaut.get(sebelumnya.patient_id) }
      : cocokkanPasien(p, calon);
    const baris = {
      no_erm: p.no_erm,
      nama: p.nama,
      status: temu.status,
      keterangan: temu.alasan || temu.catatan || "",
      baru: 0,
      diperbarui: 0,
      sama: 0,
      sudah_di_lis: 0,
      mungkin_ganda: 0,
    };
    hasil.push(baris);
    if (temu.status === "periksa") continue;

    const milikLis = temu.pasien ? orderLis.filter((o) => o.patient_id === temu.pasien.id) : [];
    const tulis = [];
    const lamaPasien = temu.pasien ? lama.filter((r) => r.patient_id === temu.pasien.id) : [];
    for (const { lab_id, ...o } of p.orders) {
      const kunci_impor = `${p.no_erm}|${o.tgl_order}`;
      const isi = { ...o, no_erm: p.no_erm, nama: p.nama };
      const sidik = sidikIsi(isi);
      const ada =
        lamaPerKunci.get(kunci_impor) ||
        lamaPasien.find((r) => (r.asal || "laporan") !== asal && kunjunganSama(r, o));
      if (ada && (ada.asal || "laporan") !== asal && (ada.hasil?.length || 0) >= o.hasil.length) {
        // Sudah masuk dari jenis berkas lain dan sama lengkapnya: jangan ditimpa.
        baris.sama += 1;
        continue;
      }
      if (ada) {
        if (ada.sidik === sidik && ada.patient_id === temu.pasien?.id) baris.sama += 1;
        else {
          baris.diperbarui += 1;
          tulis.push({ id: ada.id, ...isi, asal, sidik });
        }
        continue;
      }
      // Order yang sudah masuk LIS lewat impor otomatis e-Labkesda punya waktu permintaan yang sama.
      const waktu = Date.parse(o.tgl_order);
      if (
        milikLis.some(
          (x) =>
            x.elabkesda_id &&
            (x.elabkesda_id === lab_id || Math.abs(Date.parse(x.tgl_permintaan) - waktu) <= 120000)
        )
      ) {
        baris.sudah_di_lis += 1;
        continue;
      }
      const tgl = tanggalJakarta(new Date(waktu));
      if (milikLis.some((x) => x.tgl_permintaan && tanggalJakarta(new Date(x.tgl_permintaan)) === tgl)) {
        baris.mungkin_ganda += 1;
      }
      baris.baru += 1;
      tulis.push({ kunci_impor, sumber: "e-Labkesda", ...isi, asal, sidik });
    }
    if (!simpan || !tulis.length) continue;

    let tujuan = temu.pasien;
    if (!tujuan) {
      const { record } = await auditedWrite(base44, {
        tabel: "Patient",
        aksi: "create",
        me,
        data: {
          nama: p.nama,
          nik: p.nik,
          tgl_lahir: p.tgl_lahir,
          jenis_kelamin: p.jenis_kelamin,
          alamat: p.alamat,
          no_hp: p.no_hp,
        },
      });
      tujuan = record;
      calon.push(record);
    }
    for (const t of tulis) (t.id ? ubah : tambah).push({ ...t, patient_id: tujuan.id });
  }

  if (simpan) {
    if (tambah.length) await svc.entities.RiwayatLama.bulkCreate(tambah);
    if (ubah.length) await svc.entities.RiwayatLama.bulkUpdate(ubah);
    if (tambah.length || ubah.length) {
      await catatAudit(svc, {
        tabel: "RiwayatLama",
        record_id: null,
        aksi: tambah.length ? "create" : "update",
        data_baru: {
          keterangan: `Impor riwayat e-Labkesda (${asal})`,
          ditambah: tambah.length,
          diperbarui: ubah.length,
          kunci: [...tambah, ...ubah].map((t) => `${t.no_erm}|${t.tgl_order}`),
        },
        user_email: me?.email || "",
        petugas: me?.petugas,
      });
    }
  }
  return hasil;
}
