import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth/session";
import { brandCreatorRows, isActiveCreator, toCsv } from "@/lib/dashboard/brand-tables";
import { readStore } from "@/lib/db/store";
import { campaignsVisibleToBrand } from "@/lib/onboarding/access";
import type { SocialPlatform } from "@/types/enums";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PLATFORMS: SocialPlatform[] = ["tiktok", "instagram", "youtube", "x", "facebook"];

/** Creators who joined this brand's campaigns, filtered like the Creators page. */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session?.roles.includes("brand") && !session?.roles.includes("admin")) {
    return NextResponse.json({ ok: false, error: "Brand role required." }, { status: 401 });
  }
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "all";
  const platformParam = url.searchParams.get("platform");
  const store = await readStore();
  const ids = new Set(campaignsVisibleToBrand(store, session).map((c) => c.id));
  const now = Date.now();
  const rows = brandCreatorRows({
    submissions: store.submissions.filter((s) => ids.has(s.campaignId)),
    profiles: store.profiles,
    ledger: store.ledgerEntries,
    q: url.searchParams.get("q") ?? undefined,
    platform: PLATFORMS.find((p) => p === platformParam) ?? null,
  }).filter((r) => status === "all" || (status === "active" ? isActiveCreator(r, now) : status === "flagged" ? r.flagged : true));

  const csv = toCsv(
    ["creator", "platforms", "clips", "views", "earned_nad", "last_clip", "flagged"],
    rows.map((r) => [
      r.name,
      r.platforms.join(" "),
      r.clips,
      r.views,
      (r.paidCents / 100).toFixed(2),
      r.last.slice(0, 10),
      r.flagged ? "yes" : "no",
    ]),
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="fweta-creators.csv"',
    },
  });
}
