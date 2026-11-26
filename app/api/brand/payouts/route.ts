import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth/session";
import { parseRange } from "@/lib/dashboard/brand-metrics";
import { brandPayoutRows, toCsv } from "@/lib/dashboard/brand-tables";
import { readStore } from "@/lib/db/store";
import { campaignsVisibleToBrand } from "@/lib/onboarding/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Creator payouts from this brand's campaigns, filtered like the Payouts page. */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session?.roles.includes("brand") && !session?.roles.includes("admin")) {
    return NextResponse.json({ ok: false, error: "Brand role required." }, { status: 401 });
  }
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "all";
  const store = await readStore();
  const campaigns = campaignsVisibleToBrand(store, session);
  const ids = new Set(campaigns.map((c) => c.id));
  const rows = brandPayoutRows({
    campaigns,
    submissions: store.submissions.filter((s) => ids.has(s.campaignId)),
    profiles: store.profiles,
    ledger: store.ledgerEntries,
    q: url.searchParams.get("q") ?? undefined,
    range: parseRange(url.searchParams.get("range") ?? undefined, "all"),
  }).filter((r) => status === "all" || r.bucket === status);

  const csv = toCsv(
    ["date", "creator", "campaign", "clip", "platform", "status", "amount_nad"],
    rows.map((r) => [
      r.at.slice(0, 10),
      r.creator,
      r.campaign,
      r.submission.postUrl,
      r.submission.platform,
      r.bucket,
      (r.amountCents / 100).toFixed(2),
    ]),
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="fweta-payouts.csv"',
    },
  });
}
