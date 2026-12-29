// Pasang panel NAPZA 6 parameter + paketnya: satu klik dari Master Pemeriksaan.
// Tes/paket yang sudah ada tidak ditimpa — hanya ditandai parameter narkoba (dasar SKBN) dan
// isian kosong dilengkapi. Parameter baru dipesan lewat paket (tarif ada di paket).
import { auditedWrite, bolehTulis } from "@/lib/lab.server";
import { KATALOG_NAPZA, PAKET_NAPZA, cariTesNapza } from "@/lib/katalog-napza";

const daftar = (res) => (Array.isArray(res) ? res : res?.items || []);
const kosong = (v) => v == null || v === "" || (Array.isArray(v) && !v.length);
const OPSI = ["Negatif", "Positif"];

export async function pasangKatalogNapza(base44, { tarif }) {
  const me = await base44.auth.me();
  if (!bolehTulis(me, "Test") || !bolehTulis(me, "Paket")) {
    throw Object.assign(new Error("Hanya admin atau mutu"), { status: 403 });
  }
  const svc = base44.asServiceRole;
  const [tests, pakets] = (
    await Promise.all([
      svc.entities.Test.filter({ is_deleted: { $ne: true } }, { limit: 2000 }),
      svc.entities.Paket.filter({ is_deleted: { $ne: true } }, { limit: 1000 }),
    ])
  ).map(daftar);

  const hasil = { dibuat: [], ditandai: [], sudahAda: [], paket: "" };
  const kodeTes = [];

  for (const [i, def] of KATALOG_NAPZA.entries()) {
    const ada = cariTesNapza(tests, def);
    if (!ada) {
      await auditedWrite(base44, {
        tabel: "Test",
        aksi: "create",
        me,
        data: {
          kode: def.kode,
          nama: def.nama,
          nama_en: def.nama_en,
          bagian: "Toksikologi",
          dapat_dipesan: false,
          jenis_spesimen: "Urine",
          metode: "Imunokromatografi",
          tipe_hasil: "kualitatif",
          // Sengaja tanpa nilai_bawaan: hasil narkoba harus dipilih petugas, bukan terisi otomatis.
          opsi_hasil: OPSI,
          nilai_normal_teks: "Negatif",
          tes_narkoba: true,
          tarif: 0,
          loinc_code: def.loinc_code,
          loinc_display: def.loinc_display,
          urutan: 800 + i,
        },
      });
      kodeTes.push(def.kode);
      hasil.dibuat.push(def.nama);
      continue;
    }

    kodeTes.push(ada.kode);
    const patch = {};
    if (!ada.tes_narkoba) patch.tes_narkoba = true;
    if (ada.tipe_hasil === "kualitatif") {
      if (kosong(ada.opsi_hasil)) patch.opsi_hasil = OPSI;
      if (kosong(ada.nilai_normal_teks)) patch.nilai_normal_teks = "Negatif";
    }
    if (Object.keys(patch).length) {
      await auditedWrite(base44, { tabel: "Test", aksi: "update", id: ada.id, me, data: patch });
      hasil.ditandai.push(ada.nama);
    } else {
      hasil.sudahAda.push(ada.nama);
    }
  }

  const paket = pakets.find((p) => String(p.kode || "").toUpperCase() === PAKET_NAPZA.kode);
  if (paket) {
    hasil.paket = `Paket "${paket.nama}" sudah ada — tidak diubah.`;
  } else {
    await auditedWrite(base44, {
      tabel: "Paket",
      aksi: "create",
      me,
      data: {
        ...PAKET_NAPZA,
        bagian: "Toksikologi",
        grup_paket: "Toksikologi / NAPZA",
        tarif,
        test_kode: kodeTes,
        aktif: true,
      },
    });
    hasil.paket = `Paket "${PAKET_NAPZA.nama}" dibuat (Rp ${tarif.toLocaleString("id-ID")}).`;
  }
  return hasil;
}
