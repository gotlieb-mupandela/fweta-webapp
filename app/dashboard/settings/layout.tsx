import { BrandSettingsFrame } from "@/components/dashboard/settings-frame";
import { getSession } from "@/lib/auth/session";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (session?.primaryRole === "brand") {
    return (
      <div className="w-full">
        <BrandSettingsFrame>{children}</BrandSettingsFrame>
      </div>
    );
  }
  return <div className="w-full max-w-3xl">{children}</div>;
}
