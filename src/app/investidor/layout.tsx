import { requireArea } from "@/lib/auth/require-area";

export const dynamic = "force-dynamic";

export default async function InvestidorLayout({ children }: { children: React.ReactNode }) {
  await requireArea("investidor");
  return children;
}
