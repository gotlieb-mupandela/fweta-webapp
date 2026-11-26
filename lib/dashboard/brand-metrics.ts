import type { Campaign, LedgerEntry, Submission, ViewSnapshot } from "@/lib/db/types";
import type { SocialPlatform } from "@/types/enums";

export type RangeKey = "today" | "7d" | "30d" | "all";

export const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7D" },
  { key: "30d", label: "30D" },
  { key: "all", label: "All time" },
];

const DAY_MS = 86_400_000;

export function parseRange(value: string | string[] | undefined, fallback: RangeKey = "30d"): RangeKey {
  const raw = Array.isArray(value) ? value[0] : value;
  return RANGE_OPTIONS.some((o) => o.key === raw) ? (raw as RangeKey) : fallback;
}

export function rangeLabel(range: RangeKey): string {
  if (range === "today") return "Today";
  if (range === "7d") return "Last 7 days";
  if (range === "30d") return "Last 30 days";
  return "All time";
}

function startOfUtcDay(ms: number) {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}

/** Inclusive start of the window, or null for all time. */
export function rangeStart(range: RangeKey, now = Date.now()): number | null {
  const today = startOfUtcDay(now);
  if (range === "today") return today;
  if (range === "7d") return today - 6 * DAY_MS;
  if (range === "30d") return today - 29 * DAY_MS;
  return null;
}

function inRange(iso: string, start: number | null) {
  if (start === null) return true;
  const t = Date.parse(iso);
  return !Number.isNaN(t) && t >= start;
}

export type ViewEvent = { submissionId: string; at: string; views: number };

/**
 * Snapshots hold running totals. Growth between confirmed checks is what was
 * delivered on that day, measured from the baseline taken at submit.
 */
export function viewGrowthEvents(
  submissions: readonly Submission[],
  snapshots: readonly ViewSnapshot[],
  field: "views" | "likes" | "comments" = "views",
): ViewEvent[] {
  const byId = new Map(submissions.map((s) => [s.id, s]));
  const grouped = new Map<string, ViewSnapshot[]>();
  for (const snap of snapshots) {
    if (snap.status !== "confirmed" || !byId.has(snap.submissionId)) continue;
    const list = grouped.get(snap.submissionId) ?? [];
    list.push(snap);
    grouped.set(snap.submissionId, list);
  }
  const events: ViewEvent[] = [];
  for (const [id, list] of grouped) {
    list.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
    // Views grow from the submit baseline. Likes and comments have none, so they start at 0.
    let prev = field === "views" ? (byId.get(id)?.baselineViews ?? 0) : 0;
    for (const snap of list) {
      const value = snap[field];
      if (value == null) continue;
      const delta = value - prev;
      if (delta > 0) events.push({ submissionId: id, at: snap.recordedAt, views: delta });
      prev = Math.max(prev, value);
    }
  }
  return events;
}

export type SpendEvent = { submissionId: string; at: string; cents: number };

/** Creator pay set aside for clips, net of clawbacks. Releases only move a reserve, so they are skipped. */
export function spendEvents(
  submissions: readonly Submission[],
  ledger: readonly LedgerEntry[],
): SpendEvent[] {
  const ids = new Set(submissions.map((s) => s.id));
  const events: SpendEvent[] = [];
  for (const entry of ledger) {
    if (!entry.referenceId || !ids.has(entry.referenceId)) continue;
    if (entry.referenceType === "campaign_earning" || entry.referenceType === "campaign_reserve") {
      events.push({
        submissionId: entry.referenceId,
        at: entry.createdAt,
        cents: entry.type === "credit" ? entry.amountCents : -entry.amountCents,
      });
    } else if (entry.referenceType === "campaign_clawback") {
      events.push({ submissionId: entry.referenceId, at: entry.createdAt, cents: -entry.amountCents });
    }
  }
  return events;
}

export type DayPoint = { day: string; value: number };

/** One point per UTC day in the window. All time starts at the first event. */
export function dailySeries(
  events: readonly { at: string; value: number }[],
  range: RangeKey,
  now = Date.now(),
): DayPoint[] {
  const end = startOfUtcDay(now);
  let start = rangeStart(range, now);
  if (start === null) {
    const first = events.reduce((min, e) => Math.min(min, Date.parse(e.at)), end);
    start = Math.min(startOfUtcDay(first), end - 29 * DAY_MS);
  }
  const totals = new Map<string, number>();
  for (const e of events) {
    const t = Date.parse(e.at);
    if (Number.isNaN(t) || t < start) continue;
    const key = new Date(startOfUtcDay(t)).toISOString().slice(0, 10);
    totals.set(key, (totals.get(key) ?? 0) + e.value);
  }
  const points: DayPoint[] = [];
  for (let t = start; t <= end; t += DAY_MS) {
    const key = new Date(t).toISOString().slice(0, 10);
    points.push({ day: key, value: totals.get(key) ?? 0 });
  }
  return points;
}

export type CampaignPerformance = {
  campaign: Campaign;
  views: number;
  spendCents: number;
  /** Views the spend bought at the campaign CPM. */
  paidForViews: number;
  /** Share of views beyond what was paid for. Null when nothing was paid. */
  overdelivery: number | null;
};

export type ClipperTotal = { clipperId: string; views: number; spendCents: number; clips: number };

export type BrandMetrics = {
  range: RangeKey;
  views: number;
  spendCents: number;
  /** Cost per 1,000 delivered views. Null without views. */
  effectiveCpmCents: number | null;
  overdelivery: number | null;
  campaigns: CampaignPerformance[];
  clippers: ClipperTotal[];
  viewsByDay: DayPoint[];
  likesByDay: DayPoint[];
  commentsByDay: DayPoint[];
  postsByDay: DayPoint[];
  submissionsInRange: Submission[];
};

export function brandMetrics(input: {
  campaigns: readonly Campaign[];
  submissions: readonly Submission[];
  snapshots: readonly ViewSnapshot[];
  ledger: readonly LedgerEntry[];
  range: RangeKey;
  platform?: SocialPlatform | null;
  /** approved: clips you pay for. all: every clip not rejected. */
  scope?: "approved" | "all";
  now?: number;
}): BrandMetrics {
  const now = input.now ?? Date.now();
  const start = rangeStart(input.range, now);
  const campaignIds = new Set(input.campaigns.map((c) => c.id));
  const subs = input.submissions.filter(
    (s) => campaignIds.has(s.campaignId) && (!input.platform || s.platform === input.platform),
  );
  const counted = subs.filter((s) =>
    input.scope === "all" ? s.status !== "rejected" : s.status === "approved",
  );
  const subById = new Map(subs.map((s) => [s.id, s]));

  const views = viewGrowthEvents(counted, input.snapshots).filter((e) => inRange(e.at, start));
  const spend = spendEvents(subs, input.ledger).filter((e) => inRange(e.at, start));

  const perCampaign = new Map<string, { views: number; spend: number }>();
  const perClipper = new Map<string, ClipperTotal>();
  for (const e of views) {
    const sub = subById.get(e.submissionId)!;
    const c = perCampaign.get(sub.campaignId) ?? { views: 0, spend: 0 };
    c.views += e.views;
    perCampaign.set(sub.campaignId, c);
    const p = perClipper.get(sub.clipperId) ?? { clipperId: sub.clipperId, views: 0, spendCents: 0, clips: 0 };
    p.views += e.views;
    perClipper.set(sub.clipperId, p);
  }
  for (const e of spend) {
    const sub = subById.get(e.submissionId)!;
    const c = perCampaign.get(sub.campaignId) ?? { views: 0, spend: 0 };
    c.spend += e.cents;
    perCampaign.set(sub.campaignId, c);
    const p = perClipper.get(sub.clipperId) ?? { clipperId: sub.clipperId, views: 0, spendCents: 0, clips: 0 };
    p.spendCents += e.cents;
    perClipper.set(sub.clipperId, p);
  }
  for (const s of counted) {
    const p = perClipper.get(s.clipperId);
    if (p) p.clips += 1;
  }

  let totalPaidFor = 0;
  let totalViews = 0;
  let totalSpend = 0;
  const campaigns: CampaignPerformance[] = input.campaigns.map((campaign) => {
    const row = perCampaign.get(campaign.id) ?? { views: 0, spend: 0 };
    // Pool campaigns have no per-view price, so they cannot over- or under-deliver.
    const paidForViews =
      campaign.payModel === "cpm" && campaign.cpmCents > 0
        ? Math.round((Math.max(0, row.spend) * 1000) / campaign.cpmCents)
        : 0;
    totalViews += row.views;
    totalSpend += row.spend;
    if (paidForViews > 0) totalPaidFor += paidForViews;
    return {
      campaign,
      views: row.views,
      spendCents: row.spend,
      paidForViews,
      overdelivery: paidForViews > 0 ? (row.views - paidForViews) / paidForViews : null,
    };
  });
  const cpmViews = campaigns.reduce((sum, c) => sum + (c.paidForViews > 0 ? c.views : 0), 0);

  return {
    range: input.range,
    views: totalViews,
    spendCents: Math.max(0, totalSpend),
    // Pool campaigns pay at the close, so views can arrive before any spend.
    effectiveCpmCents: totalViews > 0 && totalSpend > 0 ? Math.round((totalSpend * 1000) / totalViews) : null,
    overdelivery: totalPaidFor > 0 ? (cpmViews - totalPaidFor) / totalPaidFor : null,
    campaigns,
    clippers: [...perClipper.values()].sort((a, b) => b.views - a.views),
    viewsByDay: dailySeries(views.map((e) => ({ at: e.at, value: e.views })), input.range, now),
    likesByDay: dailySeries(
      viewGrowthEvents(counted, input.snapshots, "likes")
        .filter((e) => inRange(e.at, start))
        .map((e) => ({ at: e.at, value: e.views })),
      input.range,
      now,
    ),
    commentsByDay: dailySeries(
      viewGrowthEvents(counted, input.snapshots, "comments")
        .filter((e) => inRange(e.at, start))
        .map((e) => ({ at: e.at, value: e.views })),
      input.range,
      now,
    ),
    postsByDay: dailySeries(
      subs.map((s) => ({ at: s.createdAt, value: 1 })),
      input.range,
      now,
    ),
    submissionsInRange: subs.filter((s) => inRange(s.createdAt, start)),
  };
}

/** Views in the last 7 days against the 7 before. */
export function weeklyPace(viewsByDay30: readonly DayPoint[]) {
  const last = viewsByDay30.slice(-7).reduce((s, p) => s + p.value, 0);
  const prior = viewsByDay30.slice(-14, -7).reduce((s, p) => s + p.value, 0);
  return { last, prior, change: prior > 0 ? (last - prior) / prior : null };
}

export const REVIEW_OVERDUE_MS = 48 * 3_600_000;
export const LOW_BUDGET_SHARE = 0.2;

export function formatPercent(share: number) {
  const pct = Math.round(share * 100);
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

/** Request time for server pages. Kept outside components so renders stay pure. */
export function requestTimeMs() {
  return Date.now();
}
