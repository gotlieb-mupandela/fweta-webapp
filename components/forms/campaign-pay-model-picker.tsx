"use client";

import { CalendarDays, Coins, Eye, Film } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { PayModel } from "@/lib/db/types";
import { cn } from "@/lib/utils";

type Option = {
  key: PayModel | "retainer";
  title: string;
  blurb: string;
  detail: string;
  icon: typeof Eye;
  available: boolean;
};

const OPTIONS: Option[] = [
  {
    key: "retainer",
    title: "Retainer",
    blurb: "Fixed amount per month",
    detail: "Pay chosen creators a set monthly fee for a set number of posts.",
    icon: CalendarDays,
    available: false,
  },
  {
    key: "cpm",
    title: "CPM",
    blurb: "Paid per 1K views on a video",
    detail: "Creators earn your rate for every 1,000 verified views, up to a cap per video.",
    icon: Eye,
    available: true,
  },
  {
    key: "per_post",
    title: "Per post",
    blurb: "Flat fee for each video",
    detail: "Every clip you approve earns the same fee, whatever its views.",
    icon: Film,
    available: true,
  },
  {
    key: "pool",
    title: "Pool",
    blurb: "Budget split by views",
    detail: "The whole budget is shared by views when the campaign ends.",
    icon: Coins,
    available: true,
  },
];

/** Small illustration per model, drawn in the theme colours. */
function Illustration({ kind }: { kind: Option["key"] }) {
  if (kind === "retainer") {
    return (
      <div className="grid h-full grid-cols-7 grid-rows-4 gap-1 p-4" aria-hidden>
        {Array.from({ length: 28 }, (_, i) => (
          <span
            key={i}
            className={cn("rounded-[3px]", i % 7 === 0 ? "bg-gold/50" : "bg-surface-2")}
          />
        ))}
      </div>
    );
  }
  if (kind === "cpm") {
    return (
      <svg viewBox="0 0 160 70" className="h-full w-full p-4" aria-hidden>
        <path d="M0 60 L25 52 L50 55 L75 38 L100 42 L125 20 L160 8 L160 70 L0 70 Z" fill="var(--gold)" fillOpacity="0.14" />
        <path d="M0 60 L25 52 L50 55 L75 38 L100 42 L125 20 L160 8" fill="none" stroke="var(--gold-deep)" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "per_post") {
    return (
      <div className="flex h-full items-end justify-center gap-2 p-4" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn(
              "relative w-9 rounded-lg border border-border bg-surface-2",
              i === 1 ? "h-16" : "h-12",
            )}
          >
            <span className="absolute inset-x-1.5 bottom-1.5 h-1.5 rounded-full bg-gold/60" />
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col justify-center gap-2 p-4" aria-hidden>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-2">
        <span className="h-full w-1/2 bg-gold-deep" />
        <span className="ml-0.5 h-full w-[30%] bg-gold" />
        <span className="ml-0.5 h-full w-[18%] bg-gold/40" />
      </div>
      <div className="flex justify-between text-[10px] tabular-nums text-muted">
        <span>50%</span>
        <span>30%</span>
        <span>20%</span>
      </div>
    </div>
  );
}

/** First step of a new campaign: choose how creators are paid. */
export function CampaignPayModelPicker({ initial }: { initial?: PayModel }) {
  const router = useRouter();
  const [choice, setChoice] = useState<PayModel | null>(initial ?? null);

  return (
    <div className="panel p-5 sm:p-6">
      <p className="text-center text-sm text-muted">Select a payment model for your campaign.</p>
      <div
        role="radiogroup"
        aria-label="Payment model"
        className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {OPTIONS.map((option) => {
          const selected = choice === option.key;
          const Icon = option.icon;
          return (
            <button
              key={option.key}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-disabled={!option.available}
              disabled={!option.available}
              onClick={() => option.available && setChoice(option.key as PayModel)}
              className={cn(
                "group relative flex min-h-64 flex-col overflow-hidden rounded-2xl border bg-surface text-left transition",
                selected
                  ? "border-gold-deep shadow-[0_0_0_3px_color-mix(in_srgb,var(--gold)_22%,transparent)]"
                  : "border-border hover:border-border-strong",
                !option.available && "cursor-not-allowed opacity-60",
              )}
            >
              <span
                className={cn(
                  "absolute right-4 top-4 flex size-4 items-center justify-center rounded-full border",
                  selected ? "border-gold-deep" : "border-border-strong",
                )}
                aria-hidden
              >
                {selected ? <span className="size-2 rounded-full bg-gold-deep" /> : null}
              </span>
              <div className="p-5 pb-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-gold-soft text-gold-deep">
                  <Icon className="size-4" aria-hidden />
                </span>
                <p className="mt-4 flex items-center gap-2 font-display text-xl tracking-tight">
                  {option.title}
                  {!option.available ? (
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 font-sans text-[10px] font-medium text-muted">
                      Coming soon
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-xs text-muted">{option.blurb}</p>
              </div>
              <div className="mx-3 h-24 rounded-xl bg-surface-2/40">
                <Illustration kind={option.key} />
              </div>
              <p className="p-5 pt-3 text-xs leading-relaxed text-muted">{option.detail}</p>
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Link href="/dashboard/brand/campaigns">
          <Button variant="secondary" size="sm">
            Cancel
          </Button>
        </Link>
        <Button
          size="sm"
          disabled={!choice}
          onClick={() => choice && router.push(`/dashboard/brand/campaigns/new?model=${choice}`)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
