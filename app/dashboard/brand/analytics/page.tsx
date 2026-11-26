import { Download, Eye, FileVideo, Film, Gauge, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { listBrandCampaigns } from "@/app/actions/campaigns";
import { listBrandSubmissions } from "@/app/actions/submissions";
import { TrendChart } from "@/components/charts/trend-chart";
import { PlatformIcon } from "@/components/admin/platform-icon";
import {
  PanelCard,
  QuietEmpty,
  SegmentedLinks,
  firstParam,
  hrefWith,
} from "@/components/dashboard/brand-ui";
import { UrlSelect } from "@/components/dashboard/url-select";
import { AvatarCircle } from "@/components/ui/avatar-circle";
import { getSession } from "@/lib/auth/session";
import { RANGE_OPTIONS, brandMetrics, parseRange, rangeLabel } from "@/lib/dashboard/brand-metrics";
import { readStore } from "@/lib/db/store";
import { PLATFORM_GUIDES } from "@/lib/platforms/guides";
import { qualifiedViewCount } from "@/lib/rewards/content-rewards";
import { cleanDisplayName } from "@/lib/text/display-name";
import { cn, formatMoney, formatNumber, shortUrl } from "@/lib/utils";
import type { SocialPlatform } from "@/types/enums";

const BASE = "/dashboard/brand/analytics";
const PLATFORMS: SocialPlatform[] = ["tiktok", "instagram", "youtube", "x", "facebook"];

export default async function BrandAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!session?.roles.includes("brand") && !session?.roles.includes("admin")) {
    redirect("/dashboard");
  }

  const raw = await searchParams;
  const range = parseRange(raw.range);
  const platformParam = firstParam(raw.platform);
  const platform = PLATFORMS.find((p) => p === platformParam) ?? null;
  const scope = firstParam(raw.scope) === "all" ? "all" : "approved";

  const [allCampaigns, submissions, store] = await Promise.all([
    listBrandCampaigns(),
    listBrandSubmissions(),
    readStore(),
  ]);
  const campaignParam = firstParam(raw.campaign);
  const selected = allCampaigns.find((c) => c.id === campaignParam) ?? null;
  const campaigns = selected ? [selected] : allCampaigns;

  const metrics = brandMetrics({
    campaigns,
    submissions,
    snapshots: store.viewSnapshots,
    ledger: store.ledgerEntries,
    range,
    platform,
    scope,
  });

  const cpmCampaigns = campaigns.filter((c) => c.payModel === "cpm" && c.cpmCents > 0);
  const listedCpm = cpmCampaigns.length
    ? Math.round(cpmCampaigns.reduce((s, c) => s + c.cpmCents, 0) / cpmCampaigns.length)
    : null;

  const profileById = new Map(store.profiles.map((p) => [p.id, p]));
  const campaignById = new Map(allCampaigns.map((c) => [c.id, c]));
  const topCreators = metrics.clippers.filter((c) => c.views > 0).slice(0, 5);
  const campaignIds = new Set(campaigns.map((c) => c.id));
  const topVideos = submissions
    .filter(
      (s) =>
        campaignIds.has(s.campaignId) &&
        (!platform || s.platform === platform) &&
        (scope === "all" ? s.status !== "rejected" : s.status === "approved"),
    )
    .map((s) => ({ s, views: qualifiedViewCount(s) }))
    .filter((row) => row.views > 0)
    .sort((a, b) => b.views - a.views)
    .slice(0, 5);

  const params = {
    scope: scope === "all" ? "all" : undefined,
    range: range === "30d" ? undefined : range,
    platform: platform ?? undefined,
    campaign: selected?.id,
  };

  const tiles = [
    { label: "Views", value: formatNumber(metrics.views), icon: Eye },
    { label: "Spend", value: formatMoney(metrics.spendCents), icon: Wallet },
    {
      label: "Effective CPM",
      value: metrics.effectiveCpmCents === null ? "n/a" : formatMoney(metrics.effectiveCpmCents),
      hint: listedCpm === null ? undefined : `Listed ${formatMoney(listedCpm)}`,
      icon: Gauge,
    },
    { label: "Submissions", value: formatNumber(metrics.submissionsInRange.length), icon: FileVideo },
  ];

  return (
    <div className="dash-stack">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <UrlSelect
          param="campaign"
          label="Campaign"
          value={selected?.id ?? ""}
          options={[
            { value: "", label: "All campaigns" },
            ...allCampaigns.map((c) => ({ value: c.id, label: c.title })),
          ]}
          className="w-full sm:w-64"
        />
        <div className="flex flex-wrap items-center gap-2">
          <UrlSelect
            param="scope"
            label="Which clips to count"
            value={scope === "all" ? "all" : ""}
            options={[
              { value: "", label: "Approved" },
              { value: "all", label: "All clips" },
            ]}
            className="w-32"
          />
          <nav aria-label="Platform" className="inline-flex items-center gap-1 rounded-full bg-surface-2 p-1">
            {PLATFORMS.map((p) => {
              const active = platform === p;
              return (
                <Link
                  key={p}
                  href={hrefWith(BASE, { ...params, platform: active ? undefined : p })}
                  scroll={false}
                  aria-label={`${PLATFORM_GUIDES[p].label}${active ? " (selected, click to clear)" : ""}`}
                  aria-current={active ? "true" : undefined}
                  title={PLATFORM_GUIDES[p].label}
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full transition",
                    active ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground",
                  )}
                >
                  <PlatformIcon platform={p} />
                </Link>
              );
            })}
          </nav>
          <SegmentedLinks
            label="Date range"
            items={RANGE_OPTIONS.map((o) => ({
              href: hrefWith(BASE, { ...params, range: o.key === "30d" ? undefined : o.key }),
              label: o.label,
              active: o.key === range,
            }))}
          />
          <a
            href="/api/brand/analytics"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-xs font-medium text-foreground transition hover:bg-surface-2"
          >
            <Download className="size-3.5" aria-hidden />
            Export
          </a>
        </div>
      </div>

      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <li key={t.label} className="stat-card flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gold-soft text-gold-deep">
              <t.icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="font-display text-xl leading-none tracking-tight tabular-nums">{t.value}</p>
              <p className="mt-1 text-xs text-muted">
                {t.label}
                {t.hint ? <span className="text-muted/80"> · {t.hint}</span> : null}
              </p>
            </div>
          </li>
        ))}
      </ul>

      <section className="panel p-5">
        <TrendChart
          points={metrics.viewsByDay}
          unit="views"
          title="Engagement"
          metrics={[
            { key: "views", label: "Views", unit: "views", points: metrics.viewsByDay },
            { key: "likes", label: "Likes", unit: "likes", points: metrics.likesByDay },
            { key: "comments", label: "Comments", unit: "comments", points: metrics.commentsByDay },
          ]}
        />
        <p className="mt-2 text-xs text-muted">
          {rangeLabel(range)}. Growth from confirmed checks on {scope === "all" ? "every clip not rejected" : "approved clips"}.
          Likes and comments show only where a check recorded them.
        </p>
      </section>

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        <PanelCard title="Top creators" icon={Users} action={rangeLabel(range)} bodyClassName={topCreators.length ? "p-0" : undefined}>
          {topCreators.length === 0 ? (
            <QuietEmpty icon={Users} title="No creator activity in this range yet" />
          ) : (
            <ul>
              {topCreators.map((row, i) => {
                const person = profileById.get(row.clipperId);
                const label = cleanDisplayName(person?.displayName ?? "") || "Creator";
                return (
                  <li key={row.clipperId} className="flex items-center gap-3 border-t border-border px-5 py-3 first:border-t-0">
                    <span className="w-4 text-xs tabular-nums text-muted">{i + 1}</span>
                    <AvatarCircle src={person?.avatarUrl} name={label} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{label}</p>
                      <p className="text-xs text-muted">
                        {row.clips} {row.clips === 1 ? "clip" : "clips"} · {formatMoney(row.spendCents)} earned
                      </p>
                    </div>
                    <p className="text-sm tabular-nums">{formatNumber(row.views)}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </PanelCard>

        <PanelCard title="Top videos" icon={Film} action="All time" bodyClassName={topVideos.length ? "p-0" : undefined}>
          {topVideos.length === 0 ? (
            <QuietEmpty icon={Film} title="No posts with views yet" />
          ) : (
            <ul>
              {topVideos.map(({ s, views }, i) => (
                <li key={s.id} className="flex items-center gap-3 border-t border-border px-5 py-3 first:border-t-0">
                  <span className="w-4 text-xs tabular-nums text-muted">{i + 1}</span>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted">
                    <PlatformIcon platform={s.platform} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <a
                      href={s.postUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={s.postUrl}
                      className="block truncate text-sm font-medium hover:underline"
                    >
                      {shortUrl(s.postUrl)}
                    </a>
                    <p className="truncate text-xs text-muted">{campaignById.get(s.campaignId)?.title}</p>
                  </div>
                  <p className="text-sm tabular-nums">{formatNumber(views)}</p>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
      </div>

      <section className="panel p-5">
        <TrendChart points={metrics.postsByDay} unit="posts" title="Posts" />
        <p className="mt-2 text-xs text-muted">{rangeLabel(range)}. Clips submitted to your campaigns.</p>
      </section>

      {allCampaigns.length ? (
        <PanelCard title="Budget by campaign" icon={Wallet} bodyClassName="p-0">
          <ul>
            {campaigns.map((c) => {
              const pct = c.budgetTotalCents ? Math.round((c.budgetSpentCents / c.budgetTotalCents) * 100) : 0;
              return (
                <li key={c.id} className="border-t border-border px-5 py-3.5 first:border-t-0">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <Link href={`/dashboard/brand/campaigns/${c.id}`} className="min-w-0 truncate font-medium hover:underline">
                      {c.title}
                    </Link>
                    <span className="shrink-0 tabular-nums text-muted">
                      {formatMoney(c.budgetSpentCents)} of {formatMoney(c.budgetTotalCents)}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(pct, 100)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </PanelCard>
      ) : null}
    </div>
  );
}
