import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function Blok({ label, value }) {
  if (!value) {
    return (
      <div>
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="text-[12px] text-muted-foreground">—</p>
      </div>
    );
  }
  let teks = value;
  try {
    teks = JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    teks = String(value);
  }
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <pre className="max-h-56 overflow-auto rounded border border-slate-800 bg-slate-950 p-2 text-[11px] leading-relaxed text-slate-100">
        {teks}
      </pre>
    </div>
  );
}

export function AuditDetailDialog({ log, open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="text-[15px]">
            {log?.tabel || "Log"} · {log?.aksi || ""}
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            {log?.user_email || "—"} · record {log?.record_id || "—"}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Blok label="Data lama" value={log?.data_lama} />
          <Blok label="Data baru" value={log?.data_baru} />
        </div>
      </DialogContent>
    </Dialog>
  );
}