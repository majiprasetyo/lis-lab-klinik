import { AlertTriangle, Check, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const BAYAR_OK = ["lunas", "dibebaskan", "ditagihkan"];

export const TAHAP_ORDER = [
  { key: "daftar", label: "Daftar" },
  { key: "bayar", label: "Bayar" },
  { key: "sampling", label: "Sampling" },
  { key: "analisa", label: "Pemeriksaan" },
  { key: "selesai", label: "Selesai" },
  { key: "diserahkan", label: "Diserahkan" },
];

/**
 * Hitung state tiap tahap alur order (`done` | `active` | `warn` | `todo`).
 * Dipisah sebagai fungsi murni agar mudah diuji.
 */
export function langkahOrder(order) {
  const status = order?.status || "terdaftar";
  const sudahBayar = BAYAR_OK.includes(order?.status_bayar);

  if (status === "batal") {
    return {
      batal: true,
      steps: TAHAP_ORDER.map((t) => ({ ...t, state: "todo", note: "" })),
    };
  }

  // Indeks tahap aktif (0..5) dan catatan opsional.
  let aktif = 0;
  let warn = false;
  let note = "";

  switch (status) {
    case "menunggu_konsul":
      aktif = 0;
      warn = true;
      note = "Menunggu konsul";
      break;
    case "menunggu_bayar":
      aktif = 1;
      warn = true;
      note = "Belum bayar";
      break;
    case "terdaftar":
      aktif = sudahBayar ? 2 : 1;
      break;
    case "sampling":
      aktif = 2;
      break;
    case "perlu_sampel_ulang":
      aktif = 2;
      warn = true;
      note = "Sampel ulang";
      break;
    case "diterima":
    case "diperiksa":
      aktif = 3;
      note = order?.hasil_sebagian ? "Sebagian selesai" : "";
      break;
    case "selesai":
      aktif = 5;
      note = "Siap diserahkan";
      break;
    case "diserahkan":
      aktif = 6; // semua selesai
      break;
    default:
      aktif = 0;
  }

  const steps = TAHAP_ORDER.map((t, i) => {
    if (i < aktif) return { ...t, state: "done", note: "" };
    if (i === aktif) {
      return { ...t, state: warn ? "warn" : "active", note };
    }
    return { ...t, state: "todo", note: "" };
  });

  return { batal: false, steps };
}

/** Stepper progres alur order horizontal: Daftar → Bayar → Sampling → Analisa → Selesai → Diserahkan. */
export function OrderStepper({ order }) {
  const { batal, steps } = langkahOrder(order);

  if (batal) {
    return (
      <div className="mb-3 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-red-800">
        <XCircle className="h-4 w-4 shrink-0" />
        Order ini berstatus dibatalkan.
      </div>
    );
  }

  return (
    <div
      className="mb-3 overflow-x-auto rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm"
      aria-label="Progres alur order"
    >
      <ol className="flex min-w-[520px] items-center">
        {steps.map((s, i) => {
          const selesai = s.state === "done";
          const aktif = s.state === "active";
          const peringatan = s.state === "warn";
          const terakhir = i === steps.length - 1;
          return (
            <li
              key={s.key}
              className={cn("flex items-center", !terakhir && "flex-1")}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors",
                    selesai && "bg-emerald-600 text-white",
                    aktif && "bg-sky-600 text-white ring-4 ring-sky-100",
                    peringatan &&
                      "bg-amber-500 text-white ring-4 ring-amber-100",
                    !selesai &&
                      !aktif &&
                      !peringatan &&
                      "border border-slate-300 bg-slate-50 text-slate-400",
                  )}
                >
                  {selesai ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
                  ) : peringatan ? (
                    <AlertTriangle className="h-3 w-3" />
                  ) : (
                    i + 1
                  )}
                </span>
                <div className="min-w-0">
                  <p
                    className={cn(
                      "whitespace-nowrap text-[12px] font-semibold leading-tight",
                      selesai && "text-emerald-800",
                      aktif && "text-sky-900",
                      peringatan && "text-amber-900",
                      !selesai && !aktif && !peringatan && "text-slate-400",
                    )}
                  >
                    {s.label}
                  </p>
                  {s.note ? (
                    <p
                      className={cn(
                        "whitespace-nowrap text-[10px] font-semibold leading-tight",
                        peringatan ? "text-amber-700" : "text-sky-700",
                      )}
                    >
                      {s.note}
                    </p>
                  ) : null}
                </div>
              </div>
              {!terakhir ? (
                <div
                  className={cn(
                    "mx-2.5 h-0.5 flex-1 rounded-full",
                    selesai ? "bg-emerald-500" : "bg-slate-200",
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
