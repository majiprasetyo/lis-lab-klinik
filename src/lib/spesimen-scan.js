import { base44 } from "@/api/base44Client";
import { daftarAktif, satuRecord } from "@/lib/lab-api";
import { barcodeDariPindaian, urutSpesimen } from "@/lib/spesimen";

/**
 * Cari order dari hasil pindai barcode spesimen atau ketikan no. lab.
 * Mengembalikan { order, patient, specimens, fokus } atau null.
 */
export async function cariOrderDariKode(teks) {
  const kode = barcodeDariPindaian(teks);
  if (!kode) return null;

  const fokus = await satuRecord("Specimen", { barcode: kode });
  let orderId = fokus?.order_id || "";

  if (!orderId) {
    const order = await satuRecord("Order", { no_lab: kode });
    orderId = order?.id || "";
  }
  if (!orderId) return null;

  const order = await base44.entities.Order.get(orderId).catch(() => null);
  if (!order) return null;

  const [specimens, patient] = await Promise.all([
    daftarAktif("Specimen", { order_id: orderId }, { sort: "created_date", limit: 100 }),
    order.patient_id
      ? base44.entities.Patient.get(order.patient_id).catch(() => null)
      : Promise.resolve(null),
  ]);

  return { order, patient, specimens: specimens.sort(urutSpesimen), fokus };
}