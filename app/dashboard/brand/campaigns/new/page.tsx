import Link from "next/link";
import { redirect } from "next/navigation";

import { getMyWallet } from "@/app/actions/wallet";
import { CampaignForm } from "@/components/forms/campaign-form";
import { CampaignPayModelPicker } from "@/components/forms/campaign-pay-model-picker";
import { Card, PageHeader } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { PAY_MODEL_LABEL, parsePayModel } from "@/lib/campaigns/pay-model";
import type { PayModel } from "@/lib/db/types";
import { formatMoney } from "@/lib/utils";

const FORM_DESCRIPTION: Record<PayModel, string> = {
  cpm: "Set the budget, the rate per 1,000 views, and platform rules.",
  per_post: "Set the budget, the flat fee per approved video, and platform rules.",
  pool: "Set the pot, the end date it is split on, and platform rules.",
};

export default async function NewCampaignPage({
  searchParams,
}: {
  searchParams: Promise<{ model?: string }>;
}) {
  const session = await getSession();
  if (!session?.roles.includes("brand") && !session?.roles.includes("admin")) {
    redirect("/dashboard");
  }

  const { model } = await searchParams;
  if (model !== "cpm" && model !== "pool" && model !== "per_post") {
    return (
      <div className="dash-stack">
        <CampaignPayModelPicker />
      </div>
    );
  }
  const payModel = parsePayModel(model);
  const wallet = await getMyWallet();

  return (
    <div className="dash-stack">
      <PageHeader
        title="New campaign"
        description={FORM_DESCRIPTION[payModel]}
        action={
          <div className="flex items-center gap-2 text-sm">
            <span className="rounded-full bg-gold-soft px-3 py-1 text-xs font-medium text-foreground">
              {PAY_MODEL_LABEL[payModel]}
            </span>
            <Link href="/dashboard/brand/campaigns/new" className="section-link">
              Change model
            </Link>
          </div>
        }
      />
      <Card className="max-w-2xl panel-interactive">
        <p className="text-sm text-muted">
          Wallet balance:{" "}
          <span className="font-medium text-foreground">{formatMoney(wallet.availableCents)}</span>
          {" · "}
          <Link href="/dashboard/brand/deposits" className="font-medium text-gold-deep hover:underline">
            Record a deposit
          </Link>
        </p>
        <p className="mt-1.5 text-xs text-muted">
          Clippers only see this campaign after you publish it. Publishing allocates the full budget from your wallet. There is no admin approval step. If the balance is short, submit an EFT and wait for confirmation.
        </p>
      </Card>
      <CampaignForm mode="create" payModel={payModel} walletAvailableCents={wallet.availableCents} />
    </div>
  );
}
