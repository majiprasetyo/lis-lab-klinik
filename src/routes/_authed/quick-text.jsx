import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import QuickTextFieldSheet from "@/components/master/QuickTextFieldSheet";
import QuickTextKelolaSheet from "@/components/master/QuickTextKelolaSheet";
import { useAuth } from "@/lib/AuthContext";
import { isAdmin } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { MODUL_QUICKTEXT } from "@/lib/quicktext";
import { muatQuickText } from "@/lib/quicktext-store";

export const Route = createFileRoute("/_authed/quick-text")({
  component: QuickTextPage,
  head: () => ({ meta: [{ title: "Teks Cepat · LIS Labkes Purwakarta" }] }),
});

function QuickTextPage() {
  const { user } = useAuth();
  const boleh = isAdmin(user);
  const [fields, setFields] = useState([]);
  const [chips, setChips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [kelola, setKelola] = useState(null);
  const [sheetField, setSheetField] = useState(false);
  const [editing, setEditing] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [f, c] = await Promise.all([
        daftarAktif("QuickTextField", {}, { sort: "urutan", limit: 300 }),
        daftarAktif("QuickText", {}, { sort: "urutan", limit: 1000 }),
      ]);
      setFields(f);
      setChips(c);
      muatQuickText(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const grup = useMemo(
    () =>
      MODUL_QUICKTEXT.map((m) => ({
        ...m,
        fields: fields
          .filter((f) => f.modul === m.value)
          .sort((a, b) => (Number(a.urutan) || 99) - (Number(b.urutan) || 99)),
      })).filter((g) => g.fields.length),
    [fields]
  );

  const chipField = useMemo(() => {
    const peta = {};
    chips.forEach((c) => {
      peta[c.kategori] = peta[c.kategori] || [];
      peta[c.kategori].push(c);
    });
    Object.values(peta).forEach((arr) =>
      arr.sort((a, b) => (Number(a.urutan) || 99) - (Number(b.urutan) || 99))
    );
    return peta;
  }, [chips]);

  if (!boleh) {
    return (
      <div>
        <PageHeader title="Teks Cepat" />
        <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Halaman ini hanya untuk admin laboratorium.
        </p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Teks Cepat"
        description="Chip isian cepat untuk semua isian teks bebas, dikelompokkan per modul"
        actions={
          <Button
            size="sm"
            className="h-8 gap-1.5 text-[12px]"
            onClick={() => {
              setEditing(null);
              setSheetField(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah field
          </Button>
        }
      >
        <p className="mt-2 rounded border border-dashed border-border bg-muted/40 px-2.5 py-2 text-[11px] leading-snug text-muted-foreground">
          Field baru hanya berfungsi bila isian dengan kunci yang sama sudah memakai komponen teks
          cepat pada formulirnya. Chip aktif tampil di bawah isian; tanpa chip, isian tampil biasa.
        </p>
      </PageHeader>

      {loading ? (
        <p className="rounded border border-border bg-card px-3 py-6 text-center text-[13px] text-muted-foreground">
          Memuat daftar field…
        </p>
      ) : !grup.length ? (
        <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Belum ada field teks cepat.
        </p>
      ) : (
        <div className="space-y-4">
          {grup.map((g) => (
            <section key={g.value}>
              <div className="mb-1.5 flex items-center gap-2">
                <h2 className="text-[12px] font-bold uppercase tracking-wide text-foreground">
                  {g.label}
                </h2>
                <span className="text-[11px] text-muted-foreground">{g.fields.length} field</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {g.fields.map((f) => {
                  const isi = chipField[f.kunci] || [];
                  const aktif = isi.filter((c) => c.aktif !== false);
                  return (
                    <div
                      key={f.id}
                      className="flex flex-col rounded border border-border bg-card px-2.5 py-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-foreground">
                            {f.label}
                          </p>
                          <p className="truncate font-mono text-[10px] text-muted-foreground">
                            {f.kunci}
                          </p>
                        </div>
                        <StatusBadge tone={f.mode === "tambah" ? "green" : "blue"}>
                          {f.mode === "tambah" ? "tambah" : "ganti"}
                        </StatusBadge>
                      </div>

                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {aktif.slice(0, 4).map((c) => (
                          <span
                            key={c.id}
                            className="rounded-full border border-border bg-white px-2 py-0.5 text-[10px] text-muted-foreground"
                          >
                            {c.teks}
                          </span>
                        ))}
                        {aktif.length > 4 ? (
                          <span className="text-[10px] font-semibold text-muted-foreground">
                            +{aktif.length - 4}
                          </span>
                        ) : null}
                        {!aktif.length ? (
                          <span className="text-[10px] italic text-muted-foreground">
                            Belum ada chip aktif — isian tampil biasa
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-auto flex items-center justify-between gap-1.5 pt-2">
                        <span className="text-[10px] text-muted-foreground">
                          {aktif.length}/{isi.length} chip aktif
                          {f.aktif === false ? " · field nonaktif" : ""}
                        </span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            className="rounded border border-border px-2 py-0.5 text-[11px] font-semibold hover:bg-muted"
                            onClick={() => setKelola(f)}
                          >
                            Kelola chip
                          </button>
                          <button
                            type="button"
                            className="rounded border border-border px-2 py-0.5 text-[11px] font-semibold hover:bg-muted"
                            onClick={() => {
                              setEditing(f);
                              setSheetField(true);
                            }}
                          >
                            Ubah
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <QuickTextKelolaSheet
        open={!!kelola}
        onOpenChange={(v) => !v && setKelola(null)}
        field={kelola}
        chips={kelola ? chipField[kelola.kunci] || [] : []}
        onSaved={muat}
      />
      <QuickTextFieldSheet
        open={sheetField}
        onOpenChange={setSheetField}
        data={editing}
        kunciTerpakai={fields}
        onSaved={muat}
      />
    </div>
  );
}