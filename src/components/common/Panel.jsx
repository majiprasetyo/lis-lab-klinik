/** Kartu bertahap untuk formulir pendaftaran. */
export function Panel({ step, title, description, actions, children }) {
  return (
    <section className="rounded border border-border bg-card">
      <header className="flex items-start justify-between gap-2 border-b border-border px-3 py-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-foreground">
            {step ? (
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                {step}
              </span>
            ) : null}
            {title}
          </p>
          {description ? (
            <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions}
      </header>
      <div className="p-3">{children}</div>
    </section>
  );
}