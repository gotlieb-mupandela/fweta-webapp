import { Users } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { listBrandSubmissions } from "@/app/actions/submissions";
import { PlatformIcon } from "@/components/admin/platform-icon";
import {
  ExportLink,
  QuietEmpty,
  SearchField,
  SegmentedLinks,
  UnderlineTabs,
  hrefWith,
} from "@/components/dashboard/brand-ui";
import { requestTimeMs } from "@/lib/dashboard/brand-metrics";
import { brandCreatorRows, isActiveCreator } from "@/lib/dashboard/brand-tables";
import { readStore } from "@/lib/db/store";
import { PLATFORM_GUIDES } from "@/lib/platforms/guides";
import { cn, formatMoney, formatNumber } from "@/lib/utils";
import type { SocialPlatform } from "@/types/enums";

import { listPublicInfluencers } from "@/lib/influencers/public";
import { AvatarCircle } from "@/components/ui/avatar-circle";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import { cleanDisplayName } from "@/lib/text/display-name";

export default async function BrandCreatorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; niche?: string; tab?: string; status?: string; platform?: string }>;
}) {
  const session = await getSession();
  if (!session?.roles.includes("brand") && !session?.roles.includes("admin")) {
    redirect("/dashboard");
  }

  const params = await searchParams;
  const tab = params.tab === "find" ? "find" : "joined";
  const tabs = (
    <UnderlineTabs
      label="Creators view"
      items={[
        { href: "/dashboard/brand/creators", label: "Joined your campaigns", active: tab === "joined" },
        { href: "/dashboard/brand/creators?tab=find", label: "Find creators", active: tab === "find" },
      ]}
    />
  );
  if (tab === "joined") {
    return (
      <div className="dash-stack">
        {tabs}
        <JoinedCreators q={params.q} status={params.status} platform={params.platform} />
      </div>
    );
  }

  const creators = await listPublicInfluencers({
    q: params.q,
    niche: params.niche,
  });

  return (
    <div className="dash-stack">
      {tabs}
      <PageHeader
        title="Creators"
        description="Influencers and clippers who finished setup. Open a profile to view rates and request a booking."
      />

      <form className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-[minmax(0,1fr)_10rem_auto] min-[400px]:items-center">
        <input type="hidden" name="tab" value="find" />
        <input
          name="q"
          defaultValue={params.q}
          placeholder="Search name or niche"
          aria-label="Search name or niche"
          className="input-capsule h-11 w-full min-w-0"
        />
        <input
          name="niche"
          defaultValue={params.niche}
          placeholder="Niche"
          aria-label="Niche"
          className="input-capsule h-11 w-full min-w-0"
        />
        <Button type="submit" size="sm" className="w-fit">
          Search
        </Button>
      </form>

      {creators.length === 0 ? (
        <EmptyState
          title="No creators yet"
          description="Creators appear here after they finish onboarding. Try a broader search."
        />
      ) : (
        <ul className="creator-grid creator-grid-2">
          {creators.map((creator) => {
            const name = cleanDisplayName(creator.displayName) || "Creator";
            return (
            <li key={creator.id} className="min-w-0">
              <Link href={`/influencers/${creator.slug}`} className="block h-full min-w-0">
                <Card className="h-full min-w-0 overflow-hidden transition hover:border-foreground/20">
                  <div className="flex min-w-0 items-start gap-3">
                    <AvatarCircle src={creator.avatarUrl} name={name} />
                    <div className="min-w-0">
                      <h2 className="wrap-anywhere font-display text-xl tracking-tight">{name}</h2>
                      <p className="mt-1 wrap-anywhere text-sm leading-relaxed text-muted">{creator.headline}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge tone="gold">{creator.niche}</Badge>
                    <Badge tone="muted">{creator.location}</Badge>
                  </div>
                </Card>
              </Link>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const PLATFORMS: SocialPlatform[] = ["tiktok", "instagram", "youtube", "x", "facebook"];
const BASE = "/dashboard/brand/creators";

/** Creators who submitted to this brand's campaigns. Active means a clip in the last 30 days. */
async function JoinedCreators({ q, status, platform: platformParam }: { q?: string; status?: string; platform?: string }) {
  const [submissions, store] = await Promise.all([listBrandSubmissions(), readStore()]);
  const now = requestTimeMs();
  const platform = PLATFORMS.find((p) => p === platformParam) ?? null;
  const all = brandCreatorRows({ submissions, profiles: store.profiles, ledger: store.ledgerEntries, q, platform });
  const filter = status === "active" || status === "flagged" ? status : "all";
  const shown = all.filter((r) => filter === "all" || (filter === "active" ? isActiveCreator(r, now) : r.flagged));
  const params = { status: filter === "all" ? undefined : filter, q: q || undefined, platform: platform ?? undefined };

  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SegmentedLinks
          label="Creator status"
          items={[
            { key: "all", label: "All", count: all.length },
            { key: "active", label: "Active", count: all.filter((r) => isActiveCreator(r, now)).length },
            { key: "flagged", label: "Flagged", count: all.filter((r) => r.flagged).length },
          ].map((t) => ({
            href: hrefWith(BASE, { ...params, status: t.key === "all" ? undefined : t.key }),
            label: t.label,
            count: t.count,
            active: t.key === filter,
          }))}
        />
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            action={BASE}
            defaultValue={q}
            placeholder="Search creators"
            keep={{ status: params.status, platform: params.platform }}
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
          <ExportLink href={hrefWith("/api/brand/creators", { ...params, status: filter })} />
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="panel">
          <QuietEmpty
            icon={Users}
            title={all.length === 0 && !q && !platform ? "No creators yet" : "No creators match"}
            description={
              all.length === 0 && !q && !platform
                ? "Creators who submit clips to your campaigns show up here with their views and pay."
                : "Try another status or platform, or clear the search."
            }
            action={
              all.length === 0 && !q && !platform ? (
                <Link href="/dashboard/brand/creators?tab=find" className="section-link">
                  Find creators to book
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="panel overflow-x-auto p-0">
          <table className="w-full min-w-[40rem] text-sm">
            <caption className="sr-only">Creators who joined your campaigns</caption>
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="px-5 py-3 font-medium">Creator</th>
                <th className="px-5 py-3 font-medium">Platforms</th>
                <th className="px-5 py-3 text-right font-medium">Clips</th>
                <th className="px-5 py-3 text-right font-medium">Views</th>
                <th className="px-5 py-3 text-right font-medium">Earned</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="px-5 py-3">
                    <span className="flex min-w-0 items-center gap-3">
                      <AvatarCircle src={r.avatarUrl} name={r.name} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{r.name}</span>
                        <span className="block text-xs text-muted">
                          {r.flagged ? "Flagged · " : ""}
                          {isActiveCreator(r, now) ? "Active" : "Quiet"}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <span className="flex gap-1.5 text-muted">
                      {r.platforms.map((p) => (
                        <PlatformIcon key={p} platform={p} />
                      ))}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">{r.clips}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatNumber(r.views)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatMoney(r.paidCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
