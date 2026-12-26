import assert from "node:assert/strict";
import test from "node:test";

import { summarizeDirectory, type AdminDirectoryRow } from "../../lib/admin/directory";

const now = new Date("2026-12-26T12:00:00.000Z");

function row(overrides: Partial<AdminDirectoryRow>): AdminDirectoryRow {
  return {
    id: "u",
    displayName: "Amara Nangolo",
    email: "amara@gmail.com",
    phone: "",
    roles: ["clipper"],
    primaryRole: "clipper",
    joinedAt: "2026-09-01T00:00:00.000Z",
    verification: "",
    socialCount: 0,
    clips: 0,
    views: 0,
    earningsCents: 0,
    availableCents: 0,
    pendingCents: 0,
    suspended: false,
    avatarUrl: null,
    verified: false,
    isTest: false,
    ...overrides,
  };
}

test("summarizeDirectory leaves test accounts out of every count but the total", () => {
  const summary = summarizeDirectory(
    [
      row({ id: "a", joinedAt: "2026-12-24T00:00:00.000Z", verified: true, availableCents: 5000, pendingCents: 100 }),
      row({ id: "b", joinedAt: "2026-12-05T00:00:00.000Z", suspended: true, availableCents: 2500 }),
      row({ id: "c", joinedAt: "2026-10-01T00:00:00.000Z", verified: true }),
      row({
        id: "t",
        isTest: true,
        joinedAt: "2026-12-25T00:00:00.000Z",
        verified: true,
        suspended: true,
        availableCents: 99999,
      }),
    ],
    now,
  );
  assert.deepEqual(summary, {
    total: 4,
    testAccounts: 1,
    realUsers: 3,
    new7d: 1,
    new30d: 2,
    verified: 2,
    suspended: 1,
    walletAvailableCents: 7500,
    walletPendingCents: 100,
  });
});

test("summarizeDirectory ignores unreadable join dates and handles no users", () => {
  assert.equal(summarizeDirectory([row({ joinedAt: "" })], now).new30d, 0);
  assert.equal(summarizeDirectory([], now).realUsers, 0);
});
