import assert from "node:assert/strict";
import test from "node:test";

import { allocateCampaignFunds } from "../../lib/campaigns/fund";
import { campaignRateLabel } from "../../lib/campaigns/pay-model";
import { FRAUD_HOLD_MS, hydrateCampaign, hydrateSubmission, projectedPayoutCents } from "../../lib/rewards/content-rewards";
import { applyConfirmedViews, clawbackSubmission, settleSubmission } from "../../lib/rewards/earnings";
import { applyClipReview } from "../../lib/rewards/review";
import { campaignCreateSchema } from "../../lib/validations/campaign";
import type { Campaign, DatabaseStore, Submission } from "../../lib/db/types";

const brand = "11111111-1111-4111-8111-111111111111";
const clipper = "22222222-2222-4222-8222-222222222222";
const now = Date.parse("2026-10-17T12:00:00.000Z");

function wallet(userId: string, availableCents: number, pendingCents = 0) {
  return { userId, availableCents, pendingCents, updatedAt: new Date(now).toISOString() };
}

function campaign(partial: Partial<Campaign> & Pick<Campaign, "id" | "payModel" | "budgetTotalCents" | "cpmCents">): Campaign {
  return hydrateCampaign({
    brandId: brand,
    title: "QA",
    description: "Cut",
    type: "clipping",
    category: "podcast",
    status: "active",
    budgetSpentCents: 0,
    minPayoutCents: 0,
    minViews: 0,
    countries: ["NA"],
    feeReservedCents: 0,
    feeChargedCents: 0,
    feeRefundedCents: 0,
    unspentReturnedCents: 0,
    poolSettledAt: null,
    closedAt: null,
    maxPayoutPerSubmissionCents: 50_000,
    platforms: ["tiktok"],
    requirements: "Hook",
    rules: "",
    assets: [],
    startDate: null,
    endDate: null,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    ...partial,
  });
}

function submission(partial: Partial<Submission> & Pick<Submission, "id" | "campaignId">): Submission {
  return hydrateSubmission({
    clipperId: clipper,
    postUrl: "https://www.tiktok.com/@kai/video/1",
    platform: "tiktok",
    status: "approved",
    reviewNote: null,
    views: 0,
    baselineViews: 0,
    payableViews: 0,
    reservedCents: 0,
    releasedCents: 0,
    earningsCents: 0,
    approvedAt: new Date(now).toISOString(),
    earningUntil: new Date(now + 7 * 86400000).toISOString(),
    holdUntil: null,
    releasedAt: null,
    payoutState: "none",
    nextPollAt: null,
    lastPolledAt: null,
    postLive: true,
    likes: null,
    comments: null,
    fraudScore: 0,
    fraudState: "clear",
    fraudReasons: [],
    appealUsed: false,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    ...partial,
  });
}

function store(campaigns: Campaign[], submissions: Submission[], available = 200_000): DatabaseStore {
  return {
    profiles: [],
    campaigns,
    submissions,
    viewSnapshots: [],
    wallets: [wallet(brand, available), wallet(clipper, 0)],
    ledgerEntries: [],
    payoutMethods: [],
    withdrawalRequests: [],
    influencerProfiles: [],
    rateCards: [],
    bookings: [],
    brandDeposits: [],
    fraudFlags: [],
    notifications: [],
    notificationDispatches: [],
    linkedAccounts: [],
    socialAccounts: [],
    workspaces: [],
    workspaceMembers: [],
    savedCampaigns: [],
    supportTickets: [],
    supportMessages: [],
    auditLog: [],
    prizeAwards: [],
    platformSettings: [],
    ugcBriefs: [],
    ugcApplications: [],
    ugcDeliveries: [],
    contentLicenses: [],
    licenseDisputes: [],
    creatorPortfolios: [],
    businessListings: [],
    creatorReviews: [],
  };
}


const FEE = 10_000;

function perPost(id: string, budgetTotalCents: number): Campaign {
  return campaign({ id, payModel: "per_post", budgetTotalCents, cpmCents: 0, maxPayoutPerSubmissionCents: FEE });
}

function pending(id: string, campaignId: string): Submission {
  return submission({
    id,
    campaignId,
    status: "pending",
    approvedAt: null,
    earningUntil: null,
  });
}

function clipperWallet(db: DatabaseStore) {
  return db.wallets.find((row) => row.userId === clipper)!;
}

test("approving a per-post clip sets aside the flat fee once", () => {
  const camp = perPost("a1111111-1111-4111-8111-111111111111", 50_000);
  const sub = pending("a2222222-2222-4222-8222-222222222222", camp.id);
  const db = store([camp], [sub]);
  allocateCampaignFunds(db, camp);

  applyClipReview(db, sub.id, { status: "approved" }, now);
  assert.equal(sub.reservedCents, FEE);
  assert.equal(sub.payoutState, "holding");
  assert.equal(sub.holdUntil, new Date(now + FRAUD_HOLD_MS).toISOString());
  assert.equal(camp.budgetSpentCents, FEE);
  assert.equal(clipperWallet(db).pendingCents, FEE);

  // More views never change a flat fee.
  applyConfirmedViews(db, sub.id, 900_000, null, null, now + 1_000);
  applyConfirmedViews(db, sub.id, 2_000_000, null, null, now + 2_000);
  assert.equal(sub.reservedCents, FEE);
  assert.equal(camp.budgetSpentCents, FEE);
  const reserves = db.ledgerEntries.filter((e) => e.referenceId === sub.id && e.referenceType === "campaign_reserve");
  assert.equal(reserves.length, 1);
  assert.equal(reserves[0].amountCents, FEE);
});

test("per-post pays what is left when the budget runs short, then completes", () => {
  const camp = perPost("b1111111-1111-4111-8111-111111111111", 25_000);
  const subs = ["b2", "b3", "b4", "b5"].map((p, i) => pending(`${p}222222-2222-4222-8222-22222222222${i}`, camp.id));
  const db = store([camp], subs);
  allocateCampaignFunds(db, camp);

  for (const sub of subs) applyClipReview(db, sub.id, { status: "approved" }, now);
  assert.deepEqual(subs.map((s) => s.reservedCents), [FEE, FEE, 5_000, 0]);
  assert.equal(camp.budgetSpentCents, 25_000);
  assert.equal(camp.status, "completed");
  assert.ok(camp.closedAt, "a spent per-post budget closes the campaign right away");
});

test("a per-post clawback returns the fee to the brand", () => {
  const camp = perPost("c1111111-1111-4111-8111-111111111111", 50_000);
  const sub = pending("c2222222-2222-4222-8222-222222222222", camp.id);
  const db = store([camp], [sub]);
  allocateCampaignFunds(db, camp);
  applyClipReview(db, sub.id, { status: "approved" }, now);

  const brandBefore = db.wallets.find((row) => row.userId === brand)!.availableCents;
  const recovered = clawbackSubmission(db, sub.id, now, "Post removed.");
  assert.equal(recovered, FEE);
  assert.equal(sub.payoutState, "clawed_back");
  assert.equal(camp.budgetSpentCents, 0);
  assert.equal(clipperWallet(db).pendingCents, 0);
  assert.ok(db.wallets.find((row) => row.userId === brand)!.availableCents > brandBefore);
});

test("a per-post fee is released after the hold when the post is still live", () => {
  const camp = perPost("d1111111-1111-4111-8111-111111111111", 50_000);
  const sub = pending("d2222222-2222-4222-8222-222222222222", camp.id);
  const db = store([camp], [sub]);
  allocateCampaignFunds(db, camp);
  applyClipReview(db, sub.id, { status: "approved" }, now);

  const early = settleSubmission(db, sub.id, now + 1_000, true, true);
  assert.equal(early.released, 0);

  const later = settleSubmission(db, sub.id, now + FRAUD_HOLD_MS + 1_000, true, true);
  assert.equal(later.released, FEE);
  assert.equal(sub.payoutState, "released");
  assert.equal(clipperWallet(db).availableCents, FEE);
  assert.equal(clipperWallet(db).pendingCents, 0);
});

test("a rejected per-post clip earns nothing", () => {
  const camp = perPost("e1111111-1111-4111-8111-111111111111", 50_000);
  const sub = pending("e2222222-2222-4222-8222-222222222222", camp.id);
  const db = store([camp], [sub]);
  allocateCampaignFunds(db, camp);
  applyClipReview(db, sub.id, { status: "rejected", reviewNote: "Off brief" }, now);
  assert.equal(sub.reservedCents, 0);
  assert.equal(camp.budgetSpentCents, 0);
  assert.equal(projectedPayoutCents(sub, camp, [sub], now), 0);
});

test("per-post campaigns validate without a CPM, CPM campaigns still need one", () => {
  const base = {
    title: "Launch clips",
    description: "Cut our launch into clips",
    type: "clipping" as const,
    category: "Lifestyle",
    budgetTotalCents: 50_000,
    cpmCents: 0,
    maxPayoutPerSubmissionCents: FEE,
    platforms: ["tiktok" as const],
  };
  assert.equal(campaignCreateSchema.safeParse({ ...base, payModel: "per_post" }).success, true);
  assert.equal(campaignCreateSchema.safeParse({ ...base, payModel: "cpm" }).success, false);
  assert.equal(campaignCreateSchema.safeParse({ ...base, payModel: "retainer" }).success, false);
});

test("rate labels follow the pay model", () => {
  const rate = { cpmCents: 2_500, budgetTotalCents: 500_000, maxPayoutPerSubmissionCents: 15_000 };
  assert.equal(campaignRateLabel({ ...rate, payModel: "cpm" }), "N$25.00 CPM");
  assert.equal(campaignRateLabel({ ...rate, payModel: "per_post" }), "N$150.00 per post");
  assert.equal(campaignRateLabel({ ...rate, payModel: "pool" }), "N$5000.00 pool");
});

test("hydration keeps per_post and falls back to CPM for unknown models", () => {
  assert.equal(perPost("f1111111-1111-4111-8111-111111111111", 1_000).payModel, "per_post");
  const odd = campaign({ id: "f2222222-2222-4222-8222-222222222222", payModel: "retainer" as Campaign["payModel"], budgetTotalCents: 1_000, cpmCents: 100 });
  assert.equal(odd.payModel, "cpm");
});
