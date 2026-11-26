import {
  AlertTriangle,
  Flame,
  Gauge,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { listBrandCampaigns } from "@/app/actions/campaigns";
import { listBrandSubmissions } from "@/app/actions/submissions";
import { getMyWallet } from "@/app/actions/wallet";
import { AvatarUpload } from "@/components/forms/avatar-upload";
import {
  MetricStrip,
  PanelCard,
  QuietEmpty,
  SegmentedLinks,
  hrefWith,
} from "@/components/dashboard/brand-ui";
import { AvatarCircle } from "@/components/ui/avatar-circle";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import {
  LOW_BUDGET_SHARE,
  RANGE_OPTIONS,
  REVIEW_OVERDUE_MS,
  brandMetrics,
  formatPercent,
  parseRange,
  rangeLabel,
  requestTimeMs,
  weeklyPace,
} from "@/lib/dashboard/brand-metrics";
import { readStore } from "@/lib/db/store";
import { cleanDisplayName } from "@/lib/text/display-name";
import { cn, formatMoney, formatNumber } from "@/lib/utils";

function greeting(now: Date) {
  const hour = Number(
    new Intl.DateTimeFormat("en-NA", { hour: "numeric", hour12: false, timeZone: "Africa/Windhoek" }).format(now),
  );
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function BrandDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!session || (!session.roles.includes("brand") && !session.roles.includes("admin"))) {
    redirect("/dashboard");
  }

  const range = parseRange((await searchParams).range);
  const [campaigns, submissions, wallet, store] = await Promise.all([
    listBrandCampaigns(),
    listBrandSubmissions(),
    getMyWallet(),
    readStore(),
  ]);

  const now = requestTimeMs();
  const base = { campaigns, submissions, snapshots: store.viewSnapshots, ledger: store.ledgerEntries, now };
  const metrics = brandMetrics({ ...base, range });
  const pace = weeklyPace(range === "30d" ? metrics.viewsByDay : brandMetrics({ ...base, range: "30d" }).viewsByDay);

  const pending = submissions.filter((s) => s.status === "pending");
  const overdue = pending.filter((s) => now - Date.parse(s.createdAt) > REVIEW_OVERDUE_MS);
  const flagged = submissions.filter((s) => s.status === "flagged" || s.fraudState === "review");
  const lowBudget = campaigns.filter(
    (c) =>
      c.status === "active" &&
      c.budgetTotalCents > 0 &&
      (c.budgetTotalCents - c.budgetSpentCents) / c.budgetTotalCents < LOW_BUDGET_SHARE,
  );

  const overperformer = metrics.campaigns
    .filter((c) => c.overdelivery !== null && c.overdelivery > 0)
    .sort((a, b) => (b.overdelivery ?? 0) - (a.overdelivery ?? 0))[0];

  const me = store.profiles.find((item) => item.id === session.id);
  const name = cleanDisplayName(me?.displayName ?? "") || "there";
  const profileById = new Map(store.profiles.map((p) => [p.id, p]));
  const topClippers = metrics.clippers.filter((c) => c.views > 0).slice(0, 5);

  const attention = [
    {
      label: "Clips to review",
      value: pending.length,
      hint: pending.length ? "Waiting on you" : "None waiting",
      href: "/dashboard/brand/submissions",
    },
    {
      label: "Overdue reviews",
      value: overdue.length,
      hint: overdue.length ? "Older than 48 hours" : "None late",
      href: "/dashboard/brand/submissions",
    },
    {
      label: "Budgets low",
      value: lowBudget.length,
      hint: lowBudget.length ? "Under 20% left" : "All above 20%",
      href: "/dashboard/brand/campaigns?status=active",
    },
    {
      label: "Flagged clips",
      value: flagged.length,
      hint: flagged.length ? "Fraud check open" : "None flagged",
      href: "/dashboard/brand/submissions?status=flagged",
    },
  ];

  return (
    <div className="dash-stack">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h2 className="font-display text-[clamp(1.6rem,4vw,2.2rem)] leading-[1.1] tracking-tight">
          {greeting(new Date(now))},
          <span className="block text-muted">{name}</span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedLinks
            label="Date range"
            items={RANGE_OPTIONS.map((o) => ({
              href: hrefWith("/dashboard/brand", { range: o.key === "30d" ? null : o.key }),
              label: o.label,
              active: o.key === range,
            }))}
          />
          <Link href="/dashboard/brand/campaigns/new">
            <Button size="sm" className="gap-1.5">
              <Plus className="size-3.5" aria-hidden />
              New campaign
            </Button>
          </Link>
        </div>
      </div>

      <MetricStrip
        title="Performance summary"
        icon={Gauge}
        action={<span className="text-xs text-muted">{rangeLabel(range)}</span>}
        items={[
          { label: "Views", value: formatNumber(metrics.views) },
          { label: "Spend", value: formatMoney(metrics.spendCents) },
          {
            label: "Effective CPM",
            value: metrics.effectiveCpmCents === null ? "n/a" : formatMoney(metrics.effectiveCpmCents),
            hint: "Spend per 1,000 views",
          },
          {
            label: "Overdelivery",
            value: metrics.overdelivery === null ? "n/a" : formatPercent(metrics.overdelivery),
            hint: "Views beyond what you paid for",
          },
        ]}
      />

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <PanelCard title="Overperforming campaign" icon={Flame}>
          {overperformer ? (
            <Link
              href={`/dashboard/brand/campaigns/${overperformer.campaign.id}`}
              className="flex h-full flex-col justify-between gap-6 rounded-xl p-1 transition hover:bg-surface-2/60"
            >
              <div>
                <p className="text-lg font-semibold tracking-tight">{overperformer.campaign.title}</p>
                <p className="mt-1 text-sm text-muted">
                  {formatNumber(overperformer.views)} views for {formatMoney(overperformer.spendCents)}
                </p>
              </div>
              <p className="flex items-baseline gap-2">
                <span className="font-display text-4xl tracking-tight text-success">
                  {formatPercent(overperformer.overdelivery ?? 0)}
                </span>
                <span className="text-sm text-muted">
                  over the {formatNumber(overperformer.paidForViews)} views paid for
                </span>
              </p>
            </Link>
          ) : (
            <QuietEmpty
              icon={Flame}
              title="No overperformer in this range"
              description="No campaign got more views than it paid for."
            />
          )}
        </PanelCard>

        <PanelCard title="Needs attention" icon={AlertTriangle} bodyClassName="p-0">
          <ul className="grid h-full grid-cols-2 gap-px bg-border">
            {attention.map((item) => (
              <li key={item.label} className="bg-surface">
                <Link href={item.href} className="block h-full px-5 py-4 transition hover:bg-surface-2/60">
                  <p className="text-xs font-medium text-muted">{item.label}</p>
                  <p
                    className={cn(
                      "mt-3 font-display text-2xl leading-none tabular-nums",
                      item.value > 0 ? "text-foreground" : "text-muted/70",
                    )}
                  >
                    {item.value}
                  </p>
                  <p className="mt-1.5 text-xs text-muted">{item.hint}</p>
                </Link>
              </li>
            ))}
          </ul>
        </PanelCard>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <PanelCard title="Insights" icon={Sparkles}>
          {pace.last === 0 && pace.prior === 0 ? (
            <QuietEmpty
              icon={Sparkles}
              title="No views in the last 14 days"
              description="Your 7-day pace shows here once clips get views."
            />
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-medium text-muted">7-day pace</p>
              <p className="font-display text-3xl tracking-tight tabular-nums">{formatNumber(pace.last)}</p>
              {pace.change === null ? (
                <p className="text-sm text-muted">First week with views. No earlier week to compare.</p>
              ) : (
                <p
                  className={cn(
                    "flex items-center gap-1.5 text-sm",
                    pace.change >= 0 ? "text-success" : "text-danger",
                  )}
                >
                  {pace.change >= 0 ? (
                    <TrendingUp className="size-4" aria-hidden />
                  ) : (
                    <TrendingDown className="size-4" aria-hidden />
                  )}
                  {formatPercent(pace.change)} vs the 7 days before ({formatNumber(pace.prior)})
                </p>
              )}
              <div className="border-t border-border pt-3 text-sm text-muted">
                Wallet {formatMoney(wallet.availableCents)} available.{" "}
                <Link href="/dashboard/brand/deposits" className="section-link">
                  Add funds
                </Link>
              </div>
            </div>
          )}
        </PanelCard>

        <PanelCard
          title="Top clippers"
          icon={Users}
          action={rangeLabel(range)}
          bodyClassName={topClippers.length ? "p-0" : undefined}
        >
          {topClippers.length === 0 ? (
            <QuietEmpty
              icon={Users}
              title="No clipper views in this range"
              description="Creators with views in this range rank here."
            />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="px-3 sm:px-5 py-2.5 font-medium">Creator</th>
                  <th className="px-3 sm:px-5 py-2.5 text-right font-medium">Views</th>
                  <th className="hidden px-3 sm:px-5 py-2.5 text-right font-medium sm:table-cell">Clips</th>
                  <th className="px-3 sm:px-5 py-2.5 text-right font-medium">Earned</th>
                </tr>
              </thead>
              <tbody>
                {topClippers.map((row, i) => {
                  const person = profileById.get(row.clipperId);
                  const label = cleanDisplayName(person?.displayName ?? "") || "Creator";
                  return (
                    <tr key={row.clipperId} className="border-t border-border">
                      <td className="px-3 sm:px-5 py-3">
                        <span className="flex min-w-0 items-center gap-3">
                          <span className="hidden w-4 text-xs tabular-nums text-muted sm:inline">{i + 1}</span>
                          <AvatarCircle src={person?.avatarUrl} name={label} size="sm" />
                          <span className="max-w-[7rem] truncate font-medium sm:max-w-none">{label}</span>
                        </span>
                      </td>
                      <td className="px-3 sm:px-5 py-3 text-right tabular-nums">{formatNumber(row.views)}</td>
                      <td className="hidden px-3 sm:px-5 py-3 text-right tabular-nums sm:table-cell">{row.clips}</td>
                      <td className="px-3 sm:px-5 py-3 text-right tabular-nums">{formatMoney(row.spendCents)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </PanelCard>
      </div>

      {session.roles.includes("brand") && me ? (
        <section className="panel p-5 sm:p-6">
          <AvatarUpload
            avatarUrl={me.avatarUrl}
            displayName={me.displayName}
            kind="profile"
            label="Business logo"
          />
        </section>
      ) : null}
    </div>
  );
}
