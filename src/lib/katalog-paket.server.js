// Pasang paket katalog Labkes (MCU & skrining) ke master Paket. Paket yang sudah ada tidak diubah;
// paket yang isinya belum lengkap di master dilewati, bukan dibuat setengah jadi.
import { auditedWrite, bolehTulis } from "@/lib/lab.server";
import { GRUP_KATALOG, KATALOG_PAKET, TES_PENUNJANG } from "@/lib/katalog-paket";
import { denganKunci } from "@/lib/nomor.server";
import { JENIS_TANPA_SPESIMEN } from "@/lib/spesimen";

const daftar = (res) => (Array.isArray(res) ? res : res?.items || []);
const rapi = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/^paket\s+/, "")
    .replace(/[^a-z0-9]/g, "");

function cari(rows, kode, nama) {
  const kunci = new Set([].concat(nama).map(rapi));
  return (
    rows.find((r) => String(r.kode || "").toUpperCase() === kode) ||
    rows.find((r) => kunci.has(rapi(r.nama)))
  );
}

/** Rencana tiap paket katalog terhadap master saat ini (tidak menulis apa pun). */
async function susun(svc) {
  const [tests, pakets] = (
    await Promise.all([
      svc.entities.Test.filter({ is_deleted: { $ne: true } }, { limit: 2000 }),
      svc.entities.Paket.filter({ is_deleted: { $ne: true } }, { limit: 1000 }),
    ])
  ).map(daftar);
  const tesAktif = tests.filter((t) => t.aktif !== false);
  const kodeAda = new Set(tesAktif.map((t) => t.kode));

  return KATALOG_PAKET.map((def) => {
    const ada = cari(pakets, def.kode, def.nama);
    const kode = new Set();
    const buatTes = [];
    const kurang = [];
    const tanpaTarif = [];
    let jumlah = 0;
    for (const x of def.isi) {
      const label = [].concat(x.nama)[0];
      const r = cari(x.paket ? pakets : tesAktif, x.paket || x.tes, x.nama);
      if (r) {
        jumlah += Number(r.tarif) || 0;
        if (!(Number(r.tarif) > 0)) tanpaTarif.push(label);
        const isi = x.paket ? r.test_kode || [] : [r.kode];
        const hilang = isi.filter((k) => !kodeAda.has(k));
        if (!isi.length || hilang.length) kurang.push([label, ...hilang].join(" "));
        isi.forEach((k) => kode.add(k));
      } else if (TES_PENUNJANG[x.tes]) {
        buatTes.push(x.tes);
        tanpaTarif.push(label);
        kode.add(x.tes);
      } else kurang.push(label);
    }
    return {
      kode: def.kode,
      nama: def.nama,
      isi: def.isi.map((x) => [].concat(x.nama)[0]),
      test_kode: [...kode],
      // Harga usulan = jumlah tarif paket/tes penyusunnya yang berlaku sekarang di LIS.
      jumlah_satuan: jumlah,
      tanpa_tarif: tanpaTarif,
      buat_tes: buatTes,
      kurang,
      status: ada ? "ada" : kurang.length ? "kurang" : "baru",
      ada: ada ? { nama: ada.nama, tarif: ada.tarif ?? null } : null,
    };
  });
}

export async function katalogPaket(base44, { simpan, tarif = {} }) {
  const me = await base44.auth.me();
  if (!bolehTulis(me, "Paket") || !bolehTulis(me, "Test")) {
    throw Object.assign(new Error("Hanya admin atau mutu yang boleh memasang katalog paket"), {
      status: 403,
    });
  }
  const svc = base44.asServiceRole;
  if (!simpan) return { paket: await susun(svc), dibuat: 0 };

  return denganKunci("Paket:katalog", async () => {
    const baru = (await susun(svc)).filter(
      (p) => p.status === "baru" && tarif[p.kode] > 0
    );
    for (const kode of new Set(baru.flatMap((p) => p.buat_tes))) {
      await auditedWrite(base44, {
        tabel: "Test",
        aksi: "create",
        me,
        data: {
          kode,
          nama: TES_PENUNJANG[kode],
          bagian: "Pemeriksaan Umum",
          dapat_dipesan: false,
          jenis_spesimen: JENIS_TANPA_SPESIMEN,
          tipe_hasil: "kualitatif",
          tarif: 0,
          urutan: 950,
        },
      });
    }
    for (const p of baru) {
      await auditedWrite(base44, {
        tabel: "Paket",
        aksi: "create",
        me,
        data: {
          kode: p.kode,
          nama: p.nama,
          // Nama ditulis utuh agar "(ART)" tidak dibaca sebagai varian.
          nama_dasar_paket: p.nama,
          bagian: "Pemeriksaan Umum",
          grup_paket: GRUP_KATALOG,
          tarif: tarif[p.kode],
          test_kode: p.test_kode,
          aktif: true,
        },
      });
    }
    return { paket: await susun(svc), dibuat: baru.length };
  });
}
