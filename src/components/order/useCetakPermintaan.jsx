import { useState } from "react";
import { toast } from "sonner";
import { PrintArea } from "@/components/common/PrintArea";
import { PermintaanCetak } from "@/components/order/PermintaanCetak";
import { base44 } from "@/api/base44Client";
import { urutkanItemHasil } from "@/lib/hasil";
import { daftarAktif } from "@/lib/lab-api";
import { siapkanPermintaanFn } from "@/lib/server-fns";

/** URL logo yang sudah termuat (maks. 2 detik) agar tidak kosong di cetakan; "" bila gagal. */
export async function muatLogo(uri) {
  if (!uri) return "";
  try {
    const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: uri });
    await new Promise((resolve) => {
      const img = new Image();
      img.onload = resolve;
      img.onerror = resolve;
      setTimeout(resolve, 2000);
      img.src = signed_url;
    });
    return signed_url;
  } catch {
    return "";
  }
}

/** Permintaan dapat dicetak setelah pemeriksaannya pasti (bukan sedang dikonsulkan / batal). */
export function bolehCetakPermintaan(order, items = []) {
  return !!order && items.length > 0 && !["menunggu_konsul", "batal"].includes(order.status);
}

/**
 * Cetak formulir permintaan pemeriksaan. Data order dimuat ulang saat tombol diklik.
 * Render `area` di halaman pemakai.
 */
export function useCetakPermintaan(orderId) {
  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(false);

  async function cetak() {
    if (memuat || data) return;
    setMemuat(true);
    try {
      const [order, items, settings] = await Promise.all([
        base44.entities.Order.get(orderId),
        daftarAktif("OrderItem", { order_id: orderId }, { sort: "bagian", limit: 200 }),
        daftarAktif("Setting", { kunci: "laboratorium" }, { limit: 1 }).catch(() => []),
      ]);
      if (!bolehCetakPermintaan(order, items)) {
        toast.error("Belum ada pemeriksaan yang dapat dicetak pada order ini");
        return;
      }
      const setting = settings[0] || null;
      const [info, patient, logoUrl] = await Promise.all([
        siapkanPermintaanFn({ data: { order_id: orderId } }),
        order.patient_id ? base44.entities.Patient.get(order.patient_id).catch(() => null) : null,
        muatLogo(setting?.logo),
      ]);
      setData({
        order,
        items: urutkanItemHasil(items, (it) => info.urutan[it.test_kode]),
        patient,
        setting,
        logoUrl,
        info,
        tautan: `${window.location.origin}/verifikasi/${info.token}`,
      });
    } catch (err) {
      toast.error(err?.message || "Gagal memuat permintaan pemeriksaan");
    } finally {
      setMemuat(false);
    }
  }

  const area = (
    <PrintArea aktif={!!data} page="A4" jenis="dokumen" onSelesai={() => setData(null)}>
      <PermintaanCetak data={data} />
    </PrintArea>
  );

  return { cetak, sibuk: memuat || !!data, area };
}
