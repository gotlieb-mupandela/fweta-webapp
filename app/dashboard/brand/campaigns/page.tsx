import { LayoutGrid, List, Megaphone, Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { listBrandCampaigns } from "@/app/actions/campaigns";
import { listBrandSubmissions } from "@/app/actions/submissions";
import {
  QuietEmpty,
  SearchField,
  SegmentedLinks,
  UnderlineTabs,
  firstParam,
  hrefWith,
} from "@/components/dashboard/brand-ui";
import { PlatformChip } from "@/components/platforms/platform-chip";
import { Badge } from "@/components/ui/card";
import { BudgetBar } from "@/components/ui/budget-bar";
import { Button } from "@/components/ui/button";
import { campaignRateLabel } from "@/lib/campaigns/pay-model";
import { campaignClipperVisibility } from "@/lib/campaigns/visibility";
import { getSession } from "@/lib/auth/session";
import { readStore } from "@/lib/db/store";
import type { Campaign, PayModel } from "@/lib/db/types";
import { cn, formatMoney } from "@/lib/utils";
import type { CampaignStatus, CampaignType } from "@/types/enums";

const MODEL_TABS: { key: PayModel | "all"; label: string }[] = [
  { key: "all", label: "All campaigns" },
  { key: "cpm", label: "CPM" },
  { key: "per_post", label: "Per post" },
  { key: "pool", label: "Pool" },
];

const STATUS_TABS: { key: CampaignStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "draft", label: "Draft" },
  { key: "pending", label: "Pending" },
  { key: "paused", label: "Paused" },
  { key: "completed", label: "Ended" },
];

const BASE = "/dashboard/brand/campaigns";
const TYPE_LABEL: Record<CampaignType, string> = { clipping: "Clipping", ugc: "UGC" };

export default async function BrandCampaignsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!session?.roles.includes("brand") && !session?.roles.includes("admin")) {
    redirect("/dashboard");
  }

  const raw = await searchParams;
  const modelParam = firstParam(raw.model);
  const statusParam = firstParam(raw.status);
  const model = MODEL_TABS.find((t) => t.key === modelParam)?.key ?? "all";
  const status = STATUS_TABS.find((t) => t.key === statusParam)?.key ?? "all";
  const q = (firstParam(raw.q) ?? "").trim();
  const view = firstParam(raw.view) === "list" ? "list" : "grid";

  const [campaigns, submissions, store] = await Promise.all([
    listBrandCampaigns(),
    listBrandSubmissions(),
    readStore(),
  ]);
  // UGC briefs left the sidebar. Brands with one still need a way back to it.
  const ugcBriefCount = store.ugcBriefs.filter((brief) => brief.brandId === session!.id).length;
  const pendingByCampaign = new Map<string, number>();
  for (const s of submissions) {
    if (s.status === "pending") pendingByCampaign.set(s.campaignId, (pendingByCampaign.get(s.campaignId) ?? 0) + 1);
  }
  const pendingTotal = [...pendingByCampaign.values()].reduce((a, b) => a + b, 0);

  const needle = q.toLowerCase();
  const matchesSearch = (c: Campaign) =>
    !needle || c.title.toLowerCase().includes(needle) || c.category.toLowerCase().includes(needle);
  const byModel = campaigns.filter((c) => (model === "all" || c.payModel === model) && matchesSearch(c));
  const shown = byModel.filter((c) => status === "all" || c.status === status);

  const params = { model: model === "all" ? undefined : model, status: status === "all" ? undefined : status, q: q || undefined, view: view === "list" ? "list" : undefined };

  return (
    <div className="dash-stack">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <UnderlineTabs
          label="Payment model"
          items={MODEL_TABS.map((t) => ({
            href: hrefWith(BASE, { ...params, model: t.key === "all" ? undefined : t.key }),
            label: t.label,
            count: campaigns.filter((c) => (t.key === "all" || c.payModel === t.key) && matchesSearch(c)).length,
            active: t.key === model,
          }))}
        />
        <div className="flex flex-wrap gap-2">
          {ugcBriefCount ? (
            <Link href="/dashboard/brand/ugc">
              <Button size="sm" variant="ghost">
                UGC briefs ({ugcBriefCount})
              </Button>
            </Link>
          ) : null}
          {pendingTotal ? (
            <Link href="/dashboard/brand/submissions">
              <Button size="sm" variant="secondary">
                Review {pendingTotal} {pendingTotal === 1 ? "clip" : "clips"}
              </Button>
            </Link>
          ) : null}
          <Link href="/dashboard/brand/campaigns/new">
            <Button size="sm" className="gap-1.5">
              <Plus className="size-3.5" aria-hidden />
              New campaign
            </Button>
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SegmentedLinks
          label="Campaign status"
          items={STATUS_TABS.map((t) => ({
            href: hrefWith(BASE, { ...params, status: t.key === "all" ? undefined : t.key }),
            label: t.label,
            count: byModel.filter((c) => t.key === "all" || c.status === t.key).length,
            active: t.key === status,
          }))}
        />
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full bg-surface-2 p-1" role="group" aria-label="Layout">
            {(["grid", "list"] as const).map((v) => {
              const Icon = v === "grid" ? LayoutGrid : List;
              return (
                <Link
                  key={v}
                  href={hrefWith(BASE, { ...params, view: v === "list" ? "list" : undefined })}
                  scroll={false}
                  aria-label={`${v} view`}
                  aria-current={view === v ? "true" : undefined}
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full transition",
                    view === v ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                </Link>
              );
            })}
          </div>
          <SearchField
            action={BASE}
            defaultValue={q}
            placeholder="Search campaigns"
            keep={{ model: params.model, status: params.status, view: params.view }}
          />
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="panel">
          <QuietEmpty
            icon={Megaphone}
            title={campaigns.length === 0 ? "No campaigns yet" : "No campaigns match"}
            description={
              campaigns.length === 0
                ? "Every campaign you launch shows up here, sorted by type and status."
                : "Try another status or clear the search."
            }
            action={
              campaigns.length === 0 ? (
                <Link href="/dashboard/brand/campaigns/new">
                  <Button size="sm" variant="gold" className="gap-1.5">
                    <Plus className="size-3.5" aria-hidden />
                    New campaign
                  </Button>
                </Link>
              ) : (
                <Link href={BASE} className="section-link">
                  Clear filters
                </Link>
              )
            }
          />
        </div>
      ) : view === "grid" ? (
        <ul className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => (
            <li key={c.id} className="min-w-0">
              <CampaignCard campaign={c} pending={pendingByCampaign.get(c.id) ?? 0} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="panel overflow-x-auto p-0">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="px-5 py-3 font-medium">Campaign</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Rate</th>
                <th className="px-5 py-3 text-right font-medium">Spent</th>
                <th className="px-5 py-3 text-right font-medium">Budget</th>
                <th className="px-5 py-3 text-right font-medium">To review</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id} className="border-t border-border transition hover:bg-surface-2/50">
                  <td className="px-5 py-3">
                    <Link href={`${BASE}/${c.id}`} className="font-medium hover:underline">
                      {c.title}
                    </Link>
                    <p className="text-xs text-muted">
                      {TYPE_LABEL[c.type]} · {c.category}
                    </p>
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">
                    {campaignRateLabel(c)}
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatMoney(c.budgetSpentCents)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatMoney(c.budgetTotalCents)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{pendingByCampaign.get(c.id) ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: CampaignStatus }) {
  const visible = campaignClipperVisibility(status).visible;
  return <Badge tone={visible ? "gold" : "muted"}>{status === "completed" ? "ended" : status}</Badge>;
}

function CampaignCard({ campaign: c, pending }: { campaign: Campaign; pending: number }) {
  const visibility = campaignClipperVisibility(c.status);
  return (
    <Link
      href={`${BASE}/${c.id}`}
      className="panel flex h-full min-w-0 flex-col gap-4 p-5 transition hover:shadow-[var(--shadow-lift)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{c.title}</p>
          <p className="mt-0.5 text-xs text-muted">
            {TYPE_LABEL[c.type]} · {campaignRateLabel(c)}
          </p>
        </div>
        <StatusBadge status={c.status} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {c.platforms.map((platform) => (
          <PlatformChip key={platform} platform={platform} />
        ))}
      </div>
      <BudgetBar spentCents={c.budgetSpentCents} totalCents={c.budgetTotalCents} className="mt-auto" />
      <p className="flex items-center justify-between text-xs text-muted">
        <span>{visibility.label}</span>
        {pending ? <span className="font-medium text-foreground">{pending} to review</span> : null}
      </p>
    </Link>
  );
}
