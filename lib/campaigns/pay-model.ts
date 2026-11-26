import type { Campaign, PayModel } from "@/lib/db/types";
import { formatMoney } from "@/lib/utils";

export const PAY_MODEL_LABEL: Record<PayModel, string> = {
  cpm: "CPM",
  pool: "Pool",
  per_post: "Per post",
};

export function parsePayModel(value: unknown): PayModel {
  return value === "pool" || value === "per_post" ? value : "cpm";
}

/** The number a creator compares campaigns by: CPM rate, whole pot, or flat fee per clip. */
export function campaignRateCents(campaign: Pick<Campaign, "payModel" | "cpmCents" | "budgetTotalCents" | "maxPayoutPerSubmissionCents">): number {
  if (campaign.payModel === "pool") return campaign.budgetTotalCents;
  if (campaign.payModel === "per_post") return campaign.maxPayoutPerSubmissionCents;
  return campaign.cpmCents;
}

/** Short rate text, e.g. "N$25.00 CPM", "N$5000.00 pool", "N$150.00 per post". */
export function campaignRateLabel(campaign: Pick<Campaign, "payModel" | "cpmCents" | "budgetTotalCents" | "maxPayoutPerSubmissionCents">): string {
  const amount = formatMoney(campaignRateCents(campaign));
  if (campaign.payModel === "pool") return `${amount} pool`;
  if (campaign.payModel === "per_post") return `${amount} per post`;
  return `${amount} CPM`;
}

/** Label for the rate stat on campaign pages. */
export function campaignRateTitle(payModel: PayModel): string {
  if (payModel === "pool") return "Pot";
  if (payModel === "per_post") return "Pay per post";
  return "CPM";
}
