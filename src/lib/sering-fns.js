import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { seringDipakai } from "@/lib/sering.server";

/** Tes satuan & paket yang paling sering dipakai 90 hari terakhir (chip cepat). */
export const seringDipakaiFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => seringDipakai(context.getBase44()));