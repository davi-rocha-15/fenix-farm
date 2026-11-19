import { PhoenixMark } from "@/components/brand/phoenix-mark";
import { Separator } from "@/components/ui/separator";
import type { SessionUser } from "@/lib/auth/users";
import { navItemsFor } from "./nav-items";
import { NavLinks } from "./nav-links";
import { SignOutButton } from "./sign-out-button";

const ROLE_LABEL = {
  admin: "Administrador",
  expositor: "Expositor",
  investidor: "Investidor",
} as const;

/**
 * Frame for every area page: bottom bar on phones, side rail from tablets up.
 * Items come from navItemsFor(role), so a role only ever sees its own links.
 */
export function AppShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const items = navItemsFor(user.role);

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      {/* Side rail: tablet and desktop */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r bg-sidebar px-3 py-5 md:flex">
        <div className="flex items-center gap-2.5 px-3">
          <PhoenixMark className="size-8" />
          <span className="text-base font-extrabold tracking-tight [font-stretch:125%]">Fenix 3D</span>
        </div>
        <nav aria-label="Principal" className="flex-1">
          <NavLinks items={items} layout="rail" />
        </nav>
        <div className="flex flex-col gap-2">
          <Separator />
          <div className="flex flex-col px-3">
            <span className="truncate text-sm font-medium">{user.name}</span>
            <span className="text-xs text-muted-foreground">{ROLE_LABEL[user.role]}</span>
          </div>
          <SignOutButton className="h-11 justify-start" />
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        {/* Top bar: phones */}
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b bg-background/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
          <PhoenixMark className="size-7" />
          <div className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="truncate text-sm font-medium">{user.name}</span>
            <span className="text-xs text-muted-foreground">{ROLE_LABEL[user.role]}</span>
          </div>
          <SignOutButton className="h-11" />
        </header>

        <main className="flex-1 px-5 py-6 pb-24 sm:px-8 md:py-10 md:pb-10">{children}</main>

        {/* Bottom bar: phones */}
        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-0 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        >
          <NavLinks items={items} layout="bar" />
        </nav>
      </div>
    </div>
  );
}
