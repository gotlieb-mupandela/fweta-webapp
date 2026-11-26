import { CircleDollarSign } from "lucide-react";
import { redirect } from "next/navigation";

import { listBrandCampaigns } from "@/app/actions/campaigns";
import { listBrandSubmissions } from "@/app/actions/submissions";
import { PlatformIcon } from "@/components/admin/platform-icon";
import {
  ExportLink,
  Pager,
  QuietEmpty,
  SearchField,
  SegmentedLinks,
  firstParam,
  hrefWith,
} from "@/components/dashboard/brand-ui";
import { UrlSelect } from "@/components/dashboard/url-select";
import { Badge } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { RANGE_OPTIONS, parseRange, requestTimeMs } from "@/lib/dashboard/brand-metrics";
import { type PayoutBucket, brandPayoutRows, pageSlice } from "@/lib/dashboard/brand-tables";
import { readStore } from "@/lib/db/store";
import { formatMoney, shortUrl } from "@/lib/utils";

const TABS: { key: PayoutBucket | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "cleared", label: "Cleared" },
  { key: "blocked", label: "Blocked" },
];

const BASE = "/dashboard/brand/payouts";

const TONE: Record<PayoutBucket, "gold" | "success" | "danger"> = {
  pending: "gold",
  cleared: "success",
  blocked: "danger",
};

function shortDate(iso: string | null) {
  if (!iso) return "n/a";
  return new Date(iso).toLocaleDateString("en-NA", { day: "numeric", month: "short", year: "numeric" });
}

export default async function BrandPayoutsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!session?.roles.includes("brand") && !session?.roles.includes("admin")) {
    redirect("/dashboard");
  }

  const raw = await searchParams;
  const tabParam = firstParam(raw.status);
  const tab = TABS.find((t) => t.key === tabParam)?.key ?? "pending";
  const q = (firstParam(raw.q) ?? "").trim();
  const range = parseRange(raw.range, "all");
  const page = Number.parseInt(firstParam(raw.page) ?? "1", 10) || 1;

  const [campaigns, submissions, store] = await Promise.all([
    listBrandCampaigns(),
    listBrandSubmissions(),
    readStore(),
  ]);
  const rows = brandPayoutRows({
    campaigns,
    submissions,
    profiles: store.profiles,
    ledger: store.ledgerEntries,
    q,
    range,
    now: requestTimeMs(),
  });
  const filtered = rows.filter((r) => tab === "all" || r.bucket === tab);
  const total = filtered.reduce((sum, r) => sum + r.amountCents, 0);
  const paged = pageSlice(filtered, page);

  const params = {
    status: tab === "pending" ? undefined : tab,
    q: q || undefined,
    range: range === "all" ? undefined : range,
  };

  return (
    <div className="dash-stack">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SegmentedLinks
          label="Payout status"
          items={TABS.map((t) => ({
            href: hrefWith(BASE, { ...params, status: t.key === "pending" ? undefined : t.key }),
            label: t.label,
            count: rows.filter((r) => t.key === "all" || r.bucket === t.key).length,
            active: t.key === tab,
          }))}
        />
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            action={BASE}
            defaultValue={q}
            placeholder="Search creator or campaign"
            keep={{ status: params.status, range: params.range }}
          />
          <UrlSelect
            param="range"
            label="Date range"
            value={range === "all" ? "" : range}
            options={[
              { value: "", label: "All time" },
              ...RANGE_OPTIONS.filter((o) => o.key !== "all").map((o) => ({
                value: o.key,
                label: o.key === "today" ? "Today" : o.key === "7d" ? "Last 7 days" : "Last 30 days",
              })),
            ]}
            className="w-36"
          />
          <ExportLink href={hrefWith("/api/brand/payouts", { status: tab, q: q || undefined, range })} />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel">
          <QuietEmpty
            icon={CircleDollarSign}
            title={rows.length === 0 ? "No payouts yet" : "Nothing here"}
            description={
              rows.length === 0
                ? "Creator pay from your campaigns' approved clips shows up here."
                : "No payouts match this status, date range, or search."
            }
          />
        </div>
      ) : (
        <>
          <div className="panel overflow-x-auto p-0">
            <table className="w-full min-w-[42rem] text-sm">
              <caption className="sr-only">Creator payouts from your campaigns</caption>
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="px-5 py-3 font-medium">Creator</th>
                  <th className="px-5 py-3 font-medium">Clip</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Clears</th>
                  <th className="px-5 py-3 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {paged.rows.map(({ submission: s, bucket, amountCents, creator, campaign }) => (
                  <tr key={s.id} className="border-t border-border">
                    <td className="px-5 py-3 font-medium">{creator}</td>
                    <td className="px-5 py-3">
                      <a
                        href={s.postUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={s.postUrl}
                        className="flex items-center gap-1.5 hover:underline"
                      >
                        <PlatformIcon platform={s.platform} />
                        {shortUrl(s.postUrl)}
                      </a>
                      <p className="text-xs text-muted">{campaign}</p>
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={TONE[bucket]}>{bucket}</Badge>
                    </td>
                    <td className="px-5 py-3 text-muted">
                      {bucket === "cleared"
                        ? shortDate(s.releasedAt)
                        : bucket === "pending"
                          ? shortDate(s.holdUntil)
                          : "On hold"}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatMoney(amountCents)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border">
                  <td colSpan={4} className="px-5 py-3 text-xs text-muted">
                    Total for {filtered.length} {filtered.length === 1 ? "payout" : "payouts"}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatMoney(total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <Pager base={BASE} params={params} page={paged.page} pages={paged.pages} total={filtered.length} />
        </>
      )}
    </div>
  );
}
