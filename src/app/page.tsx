import { redirect } from "next/navigation";
import { homeFor } from "@/lib/auth/access";
import { optionalSession } from "@/lib/auth/require-area";

// The app has no public home: send each visitor to their own area.
export default async function Home() {
  const session = await optionalSession();
  redirect(session ? homeFor(session.user.role) : "/login");
}
