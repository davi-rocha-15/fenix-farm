import { AppShell } from "@/components/shell/app-shell";
import { requireArea } from "@/lib/auth/require-area";

export const dynamic = "force-dynamic";

export default async function ExpositorLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireArea("expositor");
  return <AppShell user={user}>{children}</AppShell>;
}
