import { createFileRoute } from "@tanstack/react-router";
import { createServerClient, userFromMutuFasyankesKey } from "lis-platform/core";
import {
  ambilAntreanSkmMutuFasyankes,
  tandaiSkmMutuFasyankes,
} from "@/lib/mutufasyankes-skm.server";

// Endpoint sinkronisasi Kepuasan Pasien (SKM) ke Mutu Fasyankes Kemenkes
// (dipanggil oleh userscript `tools/lis-ke-mutufasyankes-skm.user.js` di browser petugas).
// Autentikasi: Authorization: Bearer <MUTUFASYANKES_SYNC_KEY>; berjalan sebagai MUTUFASYANKES_SYNC_EMAIL.
const tolak = (detail, status) => Response.json({ detail }, { status });

export const Route = createFileRoute("/api/ekspor-mutufasyankes")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let user;
        try {
          user = await userFromMutuFasyankesKey(request);
        } catch (e) {
          return tolak(e.message, e.status || 500);
        }
        if (!user) return tolak("Sinkronisasi Mutu Fasyankes belum diaktifkan di server", 404);

        const url = new URL(request.url);
        if (url.searchParams.get("cek") === "1") {
          return Response.json({ ok: true, akun: user.email });
        }

        const bulan = url.searchParams.get("bulan") || "";
        const semua = url.searchParams.get("semua") === "1";

        try {
          const hasil = await ambilAntreanSkmMutuFasyankes(createServerClient({ user }), {
            bulan,
            semua,
          });
          return Response.json(hasil, { status: 200 });
        } catch (e) {
          return Response.json(
            { detail: e.message, ...(e.data || {}) },
            { status: e.status && e.status < 600 ? e.status : 500 }
          );
        }
      },
      POST: async ({ request }) => {
        let user;
        try {
          user = await userFromMutuFasyankesKey(request);
        } catch (e) {
          return tolak(e.message, e.status || 500);
        }
        if (!user) return tolak("Sinkronisasi Mutu Fasyankes belum diaktifkan di server", 404);

        let body;
        try {
          body = await request.json();
        } catch {
          return tolak("Isi permintaan bukan JSON", 400);
        }

        try {
          const reset = body?.aksi === "reset_status";
          const hasil = await tandaiSkmMutuFasyankes(createServerClient({ user }), {
            items: Array.isArray(body?.items) ? body.items : [],
            reset,
          });
          return Response.json(hasil, { status: 200 });
        } catch (e) {
          return Response.json(
            { detail: e.message, ...(e.data || {}) },
            { status: e.status && e.status < 600 ? e.status : 500 }
          );
        }
      },
    },
  },
});
