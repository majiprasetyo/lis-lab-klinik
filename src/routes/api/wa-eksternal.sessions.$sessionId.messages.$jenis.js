import { createFileRoute } from "@tanstack/react-router";
import { kirimWaEksternal } from "@/lib/wa-eksternal.server";

// Kirim WhatsApp dari aplikasi lain milik lab (e-Labkes Lingkungan) lewat WA Gateway LIS.
// Autentikasi: header X-API-Key = WA_EKSTERNAL_KEY. Aturan lengkap di src/lib/wa-eksternal.server.js.
export const Route = createFileRoute("/api/wa-eksternal/sessions/$sessionId/messages/$jenis")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          return Response.json(await kirimWaEksternal(request, params), { status: 201 });
        } catch (e) {
          // `message` dibaca e-Labkes untuk ditampilkan ke petugas.
          return Response.json(
            { success: false, message: e?.status ? e.message : "Terjadi galat di server LIS." },
            { status: e?.status >= 400 && e.status < 600 ? e.status : 500 }
          );
        }
      },
    },
  },
});
