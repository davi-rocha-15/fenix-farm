import { AppShell } from "@/components/shell/app-shell";
import { requireArea } from "@/lib/auth/require-area";

export const dynamic = "force-dynamic";

export default async function InvestidorLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireArea("investidor");
  return <AppShell user={user}>{children}</AppShell>;
}
