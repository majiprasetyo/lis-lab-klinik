import { createFileRoute } from "@tanstack/react-router";

// Proksi data wilayah berkode Kemendagri (wilayah.id). Sumber aslinya tidak
// mengirim header CORS, jadi dimuat lewat server agar bisa dipakai browser.
const SUMBER = {
  provinsi: () => "provinces.json",
  kabupaten: (kode) => `regencies/${kode}.json`,
  kecamatan: (kode) => `districts/${kode}.json`,
  desa: (kode) => `villages/${kode}.json`,
};

// Pola kode induk yang dikirim sebagai parameter.
const POLA = {
  provinsi: null,
  kabupaten: /^\d{2}$/,
  kecamatan: /^\d{2}\.\d{2}$/,
  desa: /^\d{2}\.\d{2}\.\d{2}$/,
};

export const Route = createFileRoute("/api/wilayah")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const tingkat = url.searchParams.get("tingkat") || "";
        const kode = url.searchParams.get("kode") || "";
        const buat = SUMBER[tingkat];
        if (!buat) {
          return Response.json({ error: "tingkat tidak dikenal" }, { status: 400 });
        }
        const pola = POLA[tingkat];
        if (pola && !pola.test(kode)) {
          return Response.json({ error: "kode tidak valid" }, { status: 400 });
        }
        const res = await fetch(`https://wilayah.id/api/${buat(kode)}`, {
          headers: { accept: "application/json" },
        });
        if (!res.ok) {
          return Response.json({ error: `sumber wilayah ${res.status}` }, { status: 502 });
        }
        const isi = await res.json();
        const data = (isi?.data || []).map((w) => ({ kode: w.code, nama: w.name }));
        return Response.json(
          { data },
          { headers: { "cache-control": "public, max-age=86400" } }
        );
      },
    },
  },
});