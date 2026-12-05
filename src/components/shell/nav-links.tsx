"use client";

import { HouseIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { NavItem } from "./nav-items";

// Icon per area home; modules that add nav items add their icon here.
const ICONS: Record<string, LucideIcon> = {
  "/admin": HouseIcon,
  "/expositor": HouseIcon,
  "/investidor": HouseIcon,
};

function isActive(pathname: string, href: string, homes: string[]) {
  if (homes.includes(href)) return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
}

type NavLinksProps = { items: NavItem[]; layout: "bar" | "rail" };

export function NavLinks({ items, layout }: NavLinksProps) {
  const pathname = usePathname();
  const homes = items.slice(0, 1).map((item) => item.href);

  return (
    <ul className={cn(layout === "bar" ? "flex justify-around" : "flex flex-col gap-1")}>
      {items.map((item) => {
        const Icon = ICONS[item.href] ?? HouseIcon;
        const active = isActive(pathname, item.href, homes);
        return (
          <li key={item.href} className={cn(layout === "bar" && "flex-1")}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center rounded-md text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                "aria-[current=page]:text-primary",
                layout === "bar"
                  ? "min-h-14 flex-col justify-center gap-1 text-xs"
                  : "min-h-11 gap-3 px-3 text-sm aria-[current=page]:bg-accent",
              )}
            >
              <Icon aria-hidden className="size-5" />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
