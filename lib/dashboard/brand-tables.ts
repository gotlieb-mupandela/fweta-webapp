import type { Campaign, LedgerEntry, Profile, Submission } from "@/lib/db/types";
import { qualifiedViewCount } from "@/lib/rewards/content-rewards";
import { clipEarnedCents } from "@/lib/rewards/paid";
import { cleanDisplayName } from "@/lib/text/display-name";
import type { SocialPlatform } from "@/types/enums";

import { type RangeKey, rangeStart } from "./brand-metrics";

export const PAGE_SIZE = 20;

export type PayoutBucket = "pending" | "cleared" | "blocked";

/**
 * Pending: set aside and still in the earning or hold window.
 * Cleared: released to the creator's available balance.
 * Blocked: clawed back, or held by an open or upheld fraud check.
 */
export function payoutBucket(s: Submission): PayoutBucket {
  if (
    s.payoutState === "clawed_back" ||
    s.fraudState === "upheld" ||
    s.fraudState === "review" ||
    s.status === "flagged"
  ) {
    return "blocked";
  }
  if (s.payoutState === "released") return "cleared";
  return "pending";
}

export type PayoutRow = {
  submission: Submission;
  bucket: PayoutBucket;
  amountCents: number;
  creator: string;
  campaign: string;
  /** When pay was first set aside, or the clip date for older rows. */
  at: string;
};

export function brandPayoutRows(input: {
  campaigns: readonly Campaign[];
  submissions: readonly Submission[];
  profiles: readonly Profile[];
  ledger: readonly LedgerEntry[];
  q?: string;
  range?: RangeKey;
  now?: number;
}): PayoutRow[] {
  const campaignById = new Map(input.campaigns.map((c) => [c.id, c]));
  const profileById = new Map(input.profiles.map((p) => [p.id, p]));
  const needle = (input.q ?? "").trim().toLowerCase();
  const start = rangeStart(input.range ?? "all", input.now);
  return input.submissions
    .map((s) => ({
      submission: s,
      bucket: payoutBucket(s),
      amountCents: clipEarnedCents(input.ledger, s),
      creator: cleanDisplayName(profileById.get(s.clipperId)?.displayName ?? "") || "Creator",
      campaign: campaignById.get(s.campaignId)?.title ?? "Campaign",
      at: s.approvedAt ?? s.createdAt,
    }))
    .filter((r) => r.amountCents > 0 || r.submission.payoutState !== "none")
    .filter((r) => !needle || r.creator.toLowerCase().includes(needle) || r.campaign.toLowerCase().includes(needle))
    .filter((r) => start === null || Date.parse(r.at) >= start)
    .sort((a, b) => b.at.localeCompare(a.at));
}

export const ACTIVE_WINDOW_MS = 30 * 86_400_000;

export type CreatorRow = {
  id: string;
  name: string;
  avatarUrl: string | null | undefined;
  clips: number;
  views: number;
  paidCents: number;
  last: string;
  flagged: boolean;
  platforms: SocialPlatform[];
};

/** Creators who submitted to this brand's campaigns, most views first. */
export function brandCreatorRows(input: {
  submissions: readonly Submission[];
  profiles: readonly Profile[];
  ledger: readonly LedgerEntry[];
  q?: string;
  platform?: SocialPlatform | null;
}): CreatorRow[] {
  const profileById = new Map(input.profiles.map((p) => [p.id, p]));
  const rows = new Map<string, CreatorRow>();
  for (const s of input.submissions) {
    if (input.platform && s.platform !== input.platform) continue;
    const profile = profileById.get(s.clipperId);
    const row = rows.get(s.clipperId) ?? {
      id: s.clipperId,
      name: cleanDisplayName(profile?.displayName ?? "") || "Creator",
      avatarUrl: profile?.avatarUrl,
      clips: 0,
      views: 0,
      paidCents: 0,
      last: s.createdAt,
      flagged: false,
      platforms: [],
    };
    row.clips += 1;
    if (s.status === "approved") row.views += qualifiedViewCount(s);
    row.paidCents += clipEarnedCents(input.ledger, s);
    if (s.createdAt > row.last) row.last = s.createdAt;
    if (s.status === "flagged" || s.fraudState === "review" || s.fraudState === "upheld") row.flagged = true;
    if (!row.platforms.includes(s.platform)) row.platforms.push(s.platform);
    rows.set(s.clipperId, row);
  }
  const needle = (input.q ?? "").trim().toLowerCase();
  return [...rows.values()]
    .filter((r) => !needle || r.name.toLowerCase().includes(needle))
    .sort((a, b) => b.views - a.views);
}

export function isActiveCreator(row: Pick<CreatorRow, "last">, now: number) {
  return now - Date.parse(row.last) < ACTIVE_WINDOW_MS;
}

/** Quote a CSV cell. Formula prefixes are neutralised so a name cannot run in a spreadsheet. */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: (string | number)[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
}

export function pageSlice<T>(rows: T[], page: number) {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  return { rows: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE), page: current, pages };
}
