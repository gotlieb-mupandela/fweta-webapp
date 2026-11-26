import type { LucideIcon } from "lucide-react";
import { Download, Search } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export type SegmentItem = {
  href: string;
  label: string;
  count?: number;
  active: boolean;
};

/** Pill tabs that filter through the URL, so every view is linkable and server rendered. */
export function SegmentedLinks({
  items,
  label,
  className,
}: {
  items: SegmentItem[];
  label: string;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn("inline-flex max-w-full flex-wrap items-center gap-1 rounded-full bg-surface-2 p-1", className)}
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          scroll={false}
          aria-current={item.active ? "page" : undefined}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition",
            item.active
              ? "bg-surface text-foreground shadow-sm"
              : "text-muted hover:text-foreground",
          )}
        >
          {item.label}
          {item.count !== undefined ? (
            <span className={cn("tabular-nums", item.active ? "text-muted" : "text-muted/80")}>{item.count}</span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

/** Underlined tabs for the top of a page (campaign pay model, payouts views). */
export function UnderlineTabs({ items, label }: { items: SegmentItem[]; label: string }) {
  return (
    <nav aria-label={label} className="-mb-px flex max-w-full gap-5 overflow-x-auto border-b border-border">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          scroll={false}
          aria-current={item.active ? "page" : undefined}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 text-sm font-medium transition",
            item.active
              ? "border-foreground text-foreground"
              : "border-transparent text-muted hover:text-foreground",
          )}
        >
          {item.label}
          {item.count !== undefined ? <span className="tabular-nums text-muted">{item.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export type MetricItem = {
  label: string;
  value: string;
  hint?: string;
  /** Optional trailing visual, e.g. a sparkline. */
  extra?: React.ReactNode;
};

/** One panel split into equal cells, used for summary numbers. */
export function MetricStrip({
  title,
  icon: Icon,
  items,
  action,
}: {
  title?: string;
  icon?: LucideIcon;
  items: MetricItem[];
  action?: React.ReactNode;
}) {
  return (
    <section className="panel overflow-hidden p-0">
      {title ? (
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            {Icon ? <Icon className="size-4 text-muted" aria-hidden /> : null}
            {title}
          </h2>
          {action}
        </header>
      ) : null}
      <dl
        className={cn(
          // A 1px gap over the border colour draws the cell dividers at any column count.
          "grid grid-cols-2 gap-px bg-border [&>div:last-child:nth-child(odd)]:col-span-2 lg:[&>div]:col-span-1!",
          items.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4",
        )}
      >
        {items.map((item) => (
          <div key={item.label} className="flex min-w-0 flex-col bg-surface px-5 py-4">
            <dt className="text-xs font-medium text-muted">{item.label}</dt>
            <div className="mt-5 flex items-end justify-between gap-3">
              <dd className="font-display text-2xl leading-none tracking-tight text-foreground tabular-nums">
                {item.value}
              </dd>
              {item.extra}
            </div>
            {item.hint ? <p className="mt-1.5 text-xs text-muted">{item.hint}</p> : null}
          </div>
        ))}
      </dl>
    </section>
  );
}

export function PanelCard({
  title,
  icon: Icon,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("panel flex min-w-0 flex-col overflow-hidden p-0", className)}>
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          {Icon ? <Icon className="size-4 text-muted" aria-hidden /> : null}
          {title}
        </h2>
        {action ? <div className="text-xs text-muted">{action}</div> : null}
      </header>
      <div className={cn("flex-1 p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Centered empty message for use inside a panel. */
export function QuietEmpty({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 py-10 text-center", className)}>
      <span className="flex size-10 items-center justify-center rounded-full bg-gold-soft text-gold-deep">
        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      </span>
      <p className="mt-1 text-sm font-semibold text-foreground">{title}</p>
      {description ? <p className="max-w-xs text-xs leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}

/** GET search that keeps the other filters in the URL. */
export function SearchField({
  action,
  name = "q",
  defaultValue,
  placeholder,
  keep,
}: {
  action: string;
  name?: string;
  defaultValue?: string;
  placeholder: string;
  keep: Record<string, string | undefined>;
}) {
  return (
    <form action={action} role="search" className="relative w-full sm:w-64">
      {Object.entries(keep).map(([key, value]) =>
        value ? <input key={key} type="hidden" name={key} value={value} /> : null,
      )}
      <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 w-full rounded-full border border-border bg-surface pl-8 pr-3 text-sm outline-none transition placeholder:text-muted focus:border-border-strong"
      />
    </form>
  );
}

/** Builds a URL from a base path and params, dropping empty values. */
export function hrefWith(base: string, params: Record<string, string | undefined | null>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const qs = search.toString();
  return qs ? `${base}?${qs}` : base;
}

export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Download link styled like the other toolbar pills. */
export function ExportLink({ href, label = "Export" }: { href: string; label?: string }) {
  return (
    <a
      href={href}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-xs font-medium text-foreground transition hover:bg-surface-2"
    >
      <Download className="size-3.5" aria-hidden />
      {label}
    </a>
  );
}

/** Previous / next for a server-paged table. Hidden when everything fits on one page. */
export function Pager({
  base,
  params,
  page,
  pages,
  total,
}: {
  base: string;
  params: Record<string, string | undefined>;
  page: number;
  pages: number;
  total: number;
}) {
  if (pages <= 1) return null;
  const link = (n: number) => hrefWith(base, { ...params, page: n > 1 ? String(n) : undefined });
  const pill = "inline-flex h-8 items-center rounded-full border border-border px-3 text-xs font-medium transition";
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-xs text-muted">
      <span>
        Page {page} of {pages} · {total} rows
      </span>
      <span className="flex gap-2">
        {page > 1 ? (
          <Link href={link(page - 1)} scroll={false} className={cn(pill, "bg-surface text-foreground hover:bg-surface-2")}>
            Previous
          </Link>
        ) : (
          <span className={cn(pill, "text-muted/60")} aria-disabled>
            Previous
          </span>
        )}
        {page < pages ? (
          <Link href={link(page + 1)} scroll={false} className={cn(pill, "bg-surface text-foreground hover:bg-surface-2")}>
            Next
          </Link>
        ) : (
          <span className={cn(pill, "text-muted/60")} aria-disabled>
            Next
          </span>
        )}
      </span>
    </nav>
  );
}
