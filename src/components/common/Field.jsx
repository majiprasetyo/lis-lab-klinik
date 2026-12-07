import { cn } from "@/lib/utils";

const BASE =
  "h-9 w-full rounded border border-input bg-white px-2 text-[13px] text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted";

export function Field({ label, hint, required, className, children }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-[12px] font-semibold text-foreground">
        {label}
        {required ? <span className="ml-0.5 text-red-600">*</span> : null}
      </span>
      {children}
      {hint ? (
        <span className="mt-1 block text-[11px] leading-snug text-muted-foreground">{hint}</span>
      ) : null}
    </label>
  );
}

export function Input({ className, ...props }) {
  return <input className={cn(BASE, className)} {...props} />;
}

export function Select({ className, children, ...props }) {
  return (
    <select className={cn(BASE, "pr-6", className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }) {
  return (
    <textarea
      className={cn(
        "w-full rounded border border-input bg-white px-2 py-1.5 text-[13px] text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/40",
        className
      )}
      {...props}
    />
  );
}

export function num(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}