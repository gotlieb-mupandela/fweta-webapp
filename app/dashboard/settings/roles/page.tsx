import { redirect } from "next/navigation";

import { RoleSwitcher } from "@/components/dashboard/role-switcher";
import { RolesSettingsForm } from "@/components/forms/roles-settings-form";
import { WorkspaceSwitcher } from "@/components/onboarding/workspace-switcher";
import { Card, PageHeader } from "@/components/ui/card";
import { getProfileById, getSession } from "@/lib/auth/session";
import { readStore } from "@/lib/db/store";
import { activeMemberships, workspaceName } from "@/lib/onboarding/workspaces";

export default async function SettingsRolesPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const profile = await getProfileById(session.id);
  if (!profile) redirect("/login");

  const store = await readStore();
  const workspaces = profile.roles.includes("brand")
    ? activeMemberships(store, session.id).map((member) => ({
        id: member.workspaceId,
        name: workspaceName(store, member.workspaceId),
        role: member.role,
      }))
    : [];

  return (
    <div className="dash-stack">
      <PageHeader
        title="Roles & workspaces"
        description="Switch the dashboard you are in, pick which brand you manage, and choose the roles on this login."
      />

      <Card className="space-y-6">
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Active dashboard</h2>
          <p className="text-sm text-muted">
            {profile.roles.length > 1
              ? "The dashboard you see after signing in. Switching takes you straight there."
              : "Turn on another role below to switch between dashboards."}
          </p>
          <div className="max-w-sm pt-1">
            <RoleSwitcher roles={profile.roles} current={session.primaryRole} id="settings-role-switcher" />
          </div>
        </section>

        {workspaces.length > 0 ? (
          <section className="space-y-2 border-t border-border pt-6">
            <h2 className="text-sm font-semibold">Brand workspace</h2>
            <p className="text-sm text-muted">
              Campaigns, wallet, and team belong to the brand that is open. Add another brand from Team.
            </p>
            <div className="max-w-sm pt-1">
              <WorkspaceSwitcher
                workspaces={workspaces}
                activeId={profile.activeWorkspaceId ?? null}
                id="settings-workspace-switcher"
              />
            </div>
          </section>
        ) : null}
      </Card>

      <RolesSettingsForm roles={profile.roles} primaryRole={profile.primaryRole} />
    </div>
  );
}
