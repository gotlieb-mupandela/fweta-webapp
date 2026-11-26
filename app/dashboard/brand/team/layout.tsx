import { BrandSettingsFrame } from "@/components/dashboard/settings-frame";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <BrandSettingsFrame>{children}</BrandSettingsFrame>;
}
