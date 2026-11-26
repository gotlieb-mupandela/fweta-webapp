"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export type SettingsLink = { href: string; label: string };
export type SettingsSection = { label: string; links: SettingsLink[] };

/** Settings pages a brand sees, grouped like a settings sidebar. */
export const BRAND_SETTINGS: SettingsSection[] = [
  {
    label: "General",
    links: [
      { href: "/dashboard/settings/profile", label: "Profile" },
      { href: "/dashboard/settings/roles", label: "Roles & workspaces" },
      { href: "/dashboard/brand/directory", label: "Business page" },
      { href: "/dashboard/brand/team", label: "Team" },
    ],
  },
  {
    label: "Account",
    links: [
      { href: "/dashboard/settings/security", label: "Security" },
      { href: "/dashboard/settings/notifications", label: "Email preferences" },
    ],
  },
];

export const BRAND_SETTINGS_PATHS = BRAND_SETTINGS.flatMap((s) => s.links.map((l) => l.href));

/**
 * Wraps a page in the settings sub-menu when the page is one of the brand settings.
 * Any other page under the same layout (Wallet, for example) renders as it was.
 */
export function BrandSettingsFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const inSettings = BRAND_SETTINGS_PATHS.some((href) => pathname === href || pathname.startsWith(`${href}/`));
  if (!inSettings) return <>{children}</>;

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-10">
      <nav aria-label="Settings" className="min-w-0">
        <div className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:gap-5 lg:overflow-visible lg:pb-0">
          {BRAND_SETTINGS.map((section) => (
            <div key={section.label} className="flex shrink-0 gap-1 lg:flex-col lg:gap-0.5">
              <p className="eyebrow hidden px-3 pb-1.5 lg:block">{section.label}</p>
              {section.links.map((link) => {
                const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-sm transition",
                      active
                        ? "bg-gold-soft font-medium text-foreground"
                        : "text-muted hover:bg-surface-2 hover:text-foreground",
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </nav>
      <div className="min-w-0 max-w-3xl">{children}</div>
    </div>
  );
}
