// Rekam medis satu pasien: kunjungan LIS (hasil yang sudah divalidasi) + riwayat e-Labkesda.
// Dibaca dengan service role karena peran dokter tidak punya akses langsung ke tabel Result;
// peran sudah dicek di rekamMedisFn (canLihatRekamMedis).
import { formatNilai, isKualitatifAbnormal, teksHasil, urutkanItemHasil } from "@/lib/hasil";

const AKTIF = { is_deleted: { $ne: true } };
const daftar = (res) => (Array.isArray(res) ? res : res?.items || []);

export async function rekamMedis(base44, { patient_id }) {
  const svc = base44.asServiceRole;
  const pasien = daftar(
    await svc.entities.Patient.filter({ id: patient_id, ...AKTIF }, { limit: 1 })
  )[0];
  if (!pasien) throw Object.assign(new Error("Pasien tidak ditemukan"), { status: 404 });

  const [orderRes, lamaRes] = await Promise.all([
    svc.entities.Order.filter(
      { patient_id, status: { $ne: "batal" }, ...AKTIF },
      { sort: "-tgl_permintaan", limit: 1000 }
    ),
    svc.entities.RiwayatLama.filter({ patient_id, ...AKTIF }, { sort: "-tgl_order", limit: 1000 }),
  ]);
  const orders = daftar(orderRes);
  const ids = orders.map((o) => o.id);
  const [items, results] = ids.length
    ? (
        await Promise.all([
          svc.entities.OrderItem.filter({ order_id: { $in: ids }, ...AKTIF }, { limit: 5000 }),
          svc.entities.Result.filter(
            { order_id: { $in: ids }, status: "divalidasi", ...AKTIF },
            { limit: 5000 }
          ),
        ])
      ).map(daftar)
    : [[], []];
  const kodes = [...new Set(items.map((i) => i.test_kode).filter(Boolean))];
  const tests = kodes.length
    ? new Map(
        daftar(await svc.entities.Test.filter({ kode: { $in: kodes }, ...AKTIF }, { limit: 2000 })).map(
          (t) => [t.kode, t]
        )
      )
    : new Map();
  const hasilPerItem = new Map(results.map((r) => [r.order_item_id, r]));

  const lis = orders.map((o) => {
    const milik = urutkanItemHasil(
      items
        .filter((i) => i.order_id === o.id)
        .map((i) => ({ ...i, test: tests.get(i.test_kode), h: hasilPerItem.get(i.id) }))
    );
    const ada = milik.filter((i) => i.h);
    return {
      id: `lis-${o.id}`,
      sumber: "LIS",
      order_id: o.id,
      no_lab: o.no_lab || "",
      waktu: o.tgl_permintaan || o.created_date,
      status: o.status || "",
      umur: o.usia_teks || "",
      bagian: [...new Set(milik.map((i) => i.bagian).filter(Boolean))],
      pengirim: o.pengirim_nama || "",
      asal: o.asal_ruang || "",
      penanggung_jawab: "",
      pemeriksa: [...new Set(ada.map((i) => i.h.pemeriksa_nama).filter(Boolean))].join(", "),
      diagnosis: o.diagnosis_klinis === "-" ? "" : o.diagnosis_klinis || "",
      icd10: [o.diagnosis_icd10_kode, o.diagnosis_icd10_display].filter(Boolean).join(" · "),
      anamnesis: o.anamnesis || "",
      obat: [o.obat_dikonsumsi, o.lama_konsumsi_obat].filter(Boolean).join(" · "),
      hasil: ada.map(({ h, ...i }) => {
        const angka = Number.isFinite(h.nilai_angka) ? h.nilai_angka : null;
        const teks = String(h.nilai_teks || "").trim();
        return {
          bagian: i.bagian || "",
          kelompok: "",
          nama: i.test_nama || h.test_nama || "",
          nilai: teks || (angka === null ? teksHasil(h) : formatNilai(angka, i.test?.desimal)),
          angka: teks ? null : angka,
          satuan: h.satuan || "",
          rujukan: h.teks_rujukan_dipakai || i.test?.nilai_normal_teks || "",
          abnormal: h.is_kritis || !["", "N"].includes(h.flag || "") || isKualitatifAbnormal(teks),
          kritis: !!h.is_kritis,
          catatan: h.catatan || "",
        };
      }),
      belum: milik.filter((i) => !i.h).map((i) => i.test_nama),
    };
  });

  const lama = daftar(lamaRes).map((r) => ({
    id: `lama-${r.id}`,
    sumber: r.sumber || "e-Labkesda",
    order_id: "",
    no_lab: "",
    waktu: r.tgl_order,
    status: "",
    umur: r.umur || "",
    bagian: r.bagian || [],
    pengirim: "",
    asal: r.ruangan || "",
    penanggung_jawab: r.penanggung_jawab || "",
    pemeriksa: r.pemeriksa || "",
    diagnosis: "",
    icd10: "",
    anamnesis: "",
    obat: "",
    hasil: (r.hasil || []).map((h) => ({ satuan: "", rujukan: "", ...h, angka: null, kritis: false, catatan: "" })),
    belum: (r.bagian || []).filter((b) => !(r.hasil || []).some((h) => h.bagian === b)),
  }));

  return {
    pasien,
    kunjungan: [...lis, ...lama].sort((a, b) =>
      String(b.waktu || "").localeCompare(String(a.waktu || ""))
    ),
  };
}
