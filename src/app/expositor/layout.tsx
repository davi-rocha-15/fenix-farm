import { requireArea } from "@/lib/auth/require-area";

export const dynamic = "force-dynamic";

export default async function ExpositorLayout({ children }: { children: React.ReactNode }) {
  await requireArea("expositor");
  return children;
}
