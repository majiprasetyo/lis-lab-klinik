import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, Search } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { useAuth } from "@/lib/AuthContext";
import { formatTanggal } from "@/lib/format";
import { labelJk, namaBersapaan } from "@/lib/pasien";
import { canLihatRekamMedis } from "@/lib/roles";
import { cariPasienFn } from "@/lib/server-fns";
import { usiaTeks } from "@/lib/waktu";

export const Route = createFileRoute("/_authed/rekam-medis/")({
  component: CariRekamMedis,
  head: () => ({ meta: [{ title: "Rekam Medis · LIS Labkes Purwakarta" }] }),
});

function CariRekamMedis() {
  const { user } = useAuth();
  const boleh = canLihatRekamMedis(user);
  const cari = useServerFn(cariPasienFn);
  const [q, setQ] = useState("");
  const [hasil, setHasil] = useState({ kata: "", items: [], gagal: false });
  const kata = q.trim();

  useEffect(() => {
    if (!boleh || kata.length < 2) return undefined;
    let batal = false;
    const t = setTimeout(() => {
      cari({ data: { q: kata, limit: 50 } })
        .then((r) => !batal && setHasil({ kata, items: r?.items || [], gagal: false }))
        .catch(() => !batal && setHasil({ kata, items: [], gagal: true }));
    }, 250);
    return () => {
      batal = true;
      clearTimeout(t);
    };
  }, [boleh, cari, kata]);

  const pesan = !boleh
    ? "Akun Anda tidak memiliki akses ke rekam medis."
    : kata.length < 2
      ? "Ketik minimal 2 huruf nama, NIK, atau No. RM pasien."
      : hasil.kata !== kata
        ? "Mencari…"
        : hasil.gagal
          ? "Pencarian gagal. Periksa koneksi lalu coba lagi."
          : !hasil.items.length
            ? `Pasien "${kata}" tidak ditemukan. Coba ejaan lain atau sebagian nama.`
            : "";

  return (
    <div>
      <PageHeader
        title="Rekam Medis"
        description="Seluruh kunjungan pasien dari LIS dan e-Labkesda dalam satu halaman"
      />
      {boleh ? (
        <label className="relative mb-3 block max-w-[520px]">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={80}
            placeholder="Cari nama, NIK, atau No. RM"
            aria-label="Cari pasien"
            className="h-10 w-full rounded border border-border bg-white pl-9 pr-3 text-[14px]"
          />
        </label>
      ) : null}

      {pesan ? (
        <p className="rounded border border-dashed border-border px-3 py-8 text-center text-[13px] text-muted-foreground">
          {pesan}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded border border-border bg-card">
          {hasil.items.map((p) => (
            <li key={p.id}>
              <Link
                to="/rekam-medis/$patientId"
                params={{ patientId: p.id }}
                className="flex items-center gap-3 px-3 py-2 hover:bg-accent/60"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{namaBersapaan(p)}</span>
                  <span className="tnum block truncate text-[11px] text-muted-foreground">
                    {[
                      p.no_rm,
                      `${formatTanggal(p.tgl_lahir)} (${usiaTeks(p.tgl_lahir)})`,
                      labelJk(p.jenis_kelamin),
                      p.alamat,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
