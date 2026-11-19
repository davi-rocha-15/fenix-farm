import { requireArea } from "@/lib/auth/require-area";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireArea("admin");
  return children;
}
