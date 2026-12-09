import type { ReactNode } from "react";

interface AdminPageHeaderProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function AdminPageHeader({
  title,
  description,
  action,
}: Readonly<AdminPageHeaderProps>) {
  return (
    <header className="mb-6 flex flex-col gap-5 rounded-2xl border border-border/70 bg-card/80 px-5 py-6 shadow-[0_18px_50px_rgba(0,0,0,.14)] sm:px-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-primary shadow-[0_0_14px_hsl(var(--primary))]" />
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Administration
          </p>
        </div>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          {description}
        </p>
      </div>
      {action && <div className="flex shrink-0 items-center">{action}</div>}
    </header>
  );
}
