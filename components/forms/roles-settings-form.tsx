"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { updateRolesAction } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { FieldError, FieldSuccess } from "@/components/ui/input";
import type { UserRole } from "@/types/enums";

const ROLES: UserRole[] = ["brand", "influencer", "clipper"];

const ROLE_HINT: Record<string, string> = {
  brand: "Run campaigns and book creators",
  influencer: "Publish rates and get booked",
  clipper: "Earn per verified view",
};

const ROLE_LABEL: Record<string, string> = {
  brand: "Brand",
  influencer: "Influencer",
  clipper: "Clipper",
  admin: "Admin",
};

export function RolesSettingsForm({
  roles,
  primaryRole,
}: {
  roles: UserRole[];
  primaryRole: UserRole;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="panel space-y-5 p-5 md:p-7"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const selected = ROLES.filter((r) => fd.get(`role-${r}`) === "on");
        setSuccess(false);
        if (selected.length === 0) {
          setError("Pick at least one role.");
          return;
        }
        // The active dashboard is switched above. Keep it unless its role was turned off.
        const nextPrimary = selected.includes(primaryRole) ? primaryRole : selected[0];
        setError(null);
        startTransition(async () => {
          try {
            const res = await updateRolesAction({ roles: selected, primaryRole: nextPrimary });
            if (!res.ok) setError(res.error);
            else {
              setSuccess(true);
              router.refresh();
            }
          } catch {
            setError("Could not update roles. Try again.");
          }
        });
      }}
    >
      <div className="space-y-1">
        <h2 className="text-sm font-semibold">Roles on this login</h2>
        <p className="text-sm text-muted">Each role adds a dashboard. One login can be a brand and a creator.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {ROLES.map((r) => (
          <label
            key={r}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 transition hover:border-border-strong has-[:checked]:border-gold-deep has-[:checked]:bg-gold-soft/50"
          >
            <input
              type="checkbox"
              name={`role-${r}`}
              defaultChecked={roles.includes(r)}
              className="mt-0.5 size-4 accent-[var(--gold-deep)]"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{ROLE_LABEL[r]}</span>
              <span className="block text-xs leading-snug text-muted">{ROLE_HINT[r]}</span>
            </span>
          </label>
        ))}
      </div>
      <FieldError>{error}</FieldError>
      <FieldSuccess>{success ? "Roles saved." : null}</FieldSuccess>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Save roles"}
      </Button>
    </form>
  );
}
