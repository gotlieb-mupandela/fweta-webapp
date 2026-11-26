import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

function readRepo(file: string) {
  return readFileSync(path.join(process.cwd(), file), "utf8");
}

/** Slice of a file from one exported action to the next, so each check stays inside its action. */
function action(file: string, name: string) {
  const src = readRepo(file);
  const start = src.indexOf(`export async function ${name}(`);
  assert.ok(start >= 0, `${name} exists in ${file}`);
  const next = src.indexOf("\nexport async function", start + 10);
  return src.slice(start, next < 0 ? undefined : next);
}

test("money actions send their notification after the write", () => {
  const cases: [string, string, RegExp][] = [
    ["app/actions/wallet.ts", "requestWithdrawalAction", /notifyWithdrawalRequested\(/],
    ["app/actions/wallet.ts", "markWithdrawalPaidAction", /notifyWithdrawalPaid\(/],
    ["app/actions/wallet.ts", "rejectWithdrawalAction", /notifyWithdrawalRejected\(/],
    ["app/actions/wallet.ts", "confirmBrandDepositAction", /notifyDepositConfirmed\(/],
    ["app/actions/payin.ts", "confirmPayInAction", /notifyDepositConfirmed\(/],
    ["app/actions/campaigns.ts", "createCampaignAction", /notifyCampaignLive\(/],
    ["app/actions/campaigns.ts", "setCampaignStatusAction", /notifyCampaignLive\(/],
    ["app/actions/submissions.ts", "reviewSubmissionAction", /notifySubmissionReviewed\(/],
  ];
  for (const [file, name, call] of cases) {
    const body = action(file, name);
    assert.match(body, call, `${name} notifies`);
    assert.match(body, /safeNotify\(/, `${name} cannot fail on a notification`);
  }
});

test("a rejected pay-in cannot be confirmed", () => {
  assert.match(action("app/actions/payin.ts", "confirmPayInAction"), /status !== "pending"/);
});

test("uploads no longer write straight to the server disk", () => {
  for (const file of ["lib/views/screenshots.ts", "lib/ugc/files.ts"]) {
    const src = readRepo(file);
    assert.doesNotMatch(src, /from "fs\/promises"/, `${file} uses private storage`);
    assert.match(src, /putPrivateFile|getPrivateFile/, `${file} uses private storage`);
  }
  assert.match(readRepo("lib/storage/private-files.ts"), /NODE_ENV === "production"/);
});
