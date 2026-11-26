import assert from "node:assert/strict";
import test from "node:test";

import { brandMetrics } from "../../lib/dashboard/brand-metrics";
import { csvCell, pageSlice, payoutBucket, toCsv } from "../../lib/dashboard/brand-tables";
import type { Submission, ViewSnapshot } from "../../lib/db/types";

function sub(partial: Partial<Submission>): Submission {
  return { status: "approved", payoutState: "reserved", fraudState: "clear", ...partial } as Submission;
}

test("payout buckets follow payout and fraud state", () => {
  assert.equal(payoutBucket(sub({ payoutState: "holding" })), "pending");
  assert.equal(payoutBucket(sub({ payoutState: "released" })), "cleared");
  assert.equal(payoutBucket(sub({ payoutState: "clawed_back" })), "blocked");
  assert.equal(payoutBucket(sub({ payoutState: "holding", fraudState: "review" })), "blocked");
  assert.equal(payoutBucket(sub({ status: "flagged" })), "blocked");
});

test("CSV cells are quoted and cannot start a spreadsheet formula", () => {
  assert.equal(csvCell("Kai, Clips"), '"Kai, Clips"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(toCsv(["a", "b"], [[1, "x"]]), "a,b\n1,x");
});

test("pages clamp to the available range", () => {
  const rows = Array.from({ length: 45 }, (_, i) => i);
  assert.deepEqual(pageSlice(rows, 1).rows.length, 20);
  assert.equal(pageSlice(rows, 3).rows.length, 5);
  assert.equal(pageSlice(rows, 99).page, 3);
  assert.equal(pageSlice([], 1).pages, 1);
});

test("likes and comments grow from zero, and scope decides which clips count", () => {
  const now = Date.parse("2026-11-26T10:00:00.000Z");
  const campaign = { id: "c1", payModel: "cpm", cpmCents: 1000 } as never;
  const approved = sub({ id: "s1", campaignId: "c1", clipperId: "u1", platform: "tiktok", baselineViews: 100, createdAt: "2026-11-20T00:00:00.000Z" });
  const pending = sub({ id: "s2", campaignId: "c1", clipperId: "u1", platform: "tiktok", status: "pending", baselineViews: 0, createdAt: "2026-11-20T00:00:00.000Z" });
  const snap = (id: string, submissionId: string, views: number, likes: number | null, at: string): ViewSnapshot =>
    ({ id, submissionId, views, likes, comments: null, status: "confirmed", recordedAt: at }) as ViewSnapshot;
  const snapshots = [
    snap("a", "s1", 1_100, 40, "2026-11-21T00:00:00.000Z"),
    snap("b", "s1", 2_100, 90, "2026-11-22T00:00:00.000Z"),
    snap("c", "s2", 500, 5, "2026-11-22T00:00:00.000Z"),
  ];
  const base = { campaigns: [campaign], submissions: [approved, pending], snapshots, ledger: [], range: "30d" as const, now };
  const paid = brandMetrics(base);
  assert.equal(paid.views, 2_000);
  assert.equal(paid.likesByDay.reduce((s, p) => s + p.value, 0), 90);
  const everything = brandMetrics({ ...base, scope: "all" });
  assert.equal(everything.views, 2_500);
  assert.equal(everything.likesByDay.reduce((s, p) => s + p.value, 0), 95);
});
