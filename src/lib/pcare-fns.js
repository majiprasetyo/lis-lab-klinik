import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  daftarAntrianPcare,
  kirimOrderPcare,
  tandaiManualPcare,
} from "@/lib/pcare-bridging.server";

/** Pratinjau (dryRun) payload pengiriman PCare — tanpa memanggil PCare. */
export const pratinjauKirimPcareFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    kirimOrderPcare(context.getBase44(), { order_id: data.order_id, dryRun: true })
  );

/** Kirim sungguhan ke PCare (idempoten: langkah yang sudah ok dilewati). */
export const kirimOrderPcareFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ order_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    kirimOrderPcare(context.getBase44(), { order_id: data.order_id, dryRun: false })
  );

/** Antrian bridging PCare satu bulan pelayanan. */
export const daftarAntrianPcareFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      periode: z.string().regex(/^\d{4}-\d{2}$/, "Periode harus berformat YYYY-MM"),
      jenis_layanan: z.enum(["prolanis_prb", "skrining", "semua"]),
      status: z.enum(["all", "belum", "terkirim", "sebagian", "gagal", "manual"]).optional(),
    })
  )
  .handler(async ({ data, context }) => daftarAntrianPcare(context.getBase44(), data));

/** Tandai order sudah diinput manual di PCare. */
export const tandaiManualPcareFn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      order_id: z.string().min(1),
      no_kunjungan: z.string().min(1).max(60),
      catatan: z.string().max(500).optional(),
    })
  )
  .handler(async ({ data, context }) => tandaiManualPcare(context.getBase44(), data));