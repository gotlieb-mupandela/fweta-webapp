import { ArrowDownLeft, ArrowUpRight, Receipt } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getMyWallet } from "@/app/actions/wallet";
import { MetricStrip, PanelCard, QuietEmpty } from "@/components/dashboard/brand-ui";
import { PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import { readStore } from "@/lib/db/store";
import { cn, formatMoney } from "@/lib/utils";

const RECENT_LIMIT = 25;

export default async function SettingsWalletPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [wallet, store] = await Promise.all([getMyWallet(), readStore()]);
  const creatorPayout = session.primaryRole === "clipper" || session.primaryRole === "influencer";
  const entries = store.ledgerEntries
    .filter((e) => e.userId === session.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, RECENT_LIMIT);
  const pendingDeposits = creatorPayout
    ? 0
    : store.brandDeposits
        .filter((d) => d.brandId === session.id && d.status === "pending")
        .reduce((s, d) => s + d.amountCents, 0);

  return (
    <div className="dash-stack">
      <PageHeader
        title="Wallet"
        description={
          creatorPayout
            ? "Available can be withdrawn by Namibian EFT. Pending is money set aside until a hold ends. Bank payouts are marked paid by an admin."
            : "Available balance pays for campaigns and bookings. Pending is money set aside until a hold ends."
        }
        action={
          creatorPayout ? (
            <div className="flex flex-wrap gap-2">
              <Link href="/dashboard/settings/payout">
                <Button size="sm" variant="secondary">
                  Payout method
                </Button>
              </Link>
              <Link href="/dashboard/settings/withdraw">
                <Button size="sm">Request a payout</Button>
              </Link>
            </div>
          ) : (
            <Link href="/dashboard/brand/deposits">
              <Button size="sm">Record a deposit</Button>
            </Link>
          )
        }
      />

      <MetricStrip
        items={[
          { label: "Available balance", value: formatMoney(wallet.availableCents) },
          { label: "Pending", value: formatMoney(wallet.pendingCents) },
          creatorPayout
            ? { label: "Withdraws to", value: "EFT", hint: "Your saved bank account" }
            : { label: "Deposits awaiting check", value: formatMoney(pendingDeposits), hint: "Credited once an admin confirms" },
        ]}
      />

      <PanelCard title="Transactions" icon={Receipt} bodyClassName={entries.length ? "p-0" : undefined}>
        {entries.length === 0 ? (
          <QuietEmpty
            icon={Receipt}
            title="No transactions yet"
            description="Credits and withdrawals will appear here."
          />
        ) : (
          <ul>
            {entries.map((e) => {
              const credit = e.type === "credit";
              return (
                <li key={e.id} className="flex items-center gap-3 border-t border-border px-5 py-3 first:border-t-0">
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full",
                      credit ? "bg-success-soft text-success" : "bg-surface-2 text-muted",
                    )}
                  >
                    {credit ? <ArrowDownLeft className="size-4" aria-hidden /> : <ArrowUpRight className="size-4" aria-hidden />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.reason}</p>
                    <p className="text-xs text-muted">
                      {new Date(e.createdAt).toLocaleDateString("en-NA", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </div>
                  <p className={cn("text-sm tabular-nums", credit ? "text-success" : "text-foreground")}>
                    {credit ? "+" : "−"}
                    {formatMoney(e.amountCents)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </PanelCard>
    </div>
  );
}
