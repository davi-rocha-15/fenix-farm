import { AppShell } from "@/components/shell/app-shell";
import { requireArea } from "@/lib/auth/require-area";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireArea("admin");
  return <AppShell user={user}>{children}</AppShell>;
}
