"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Home, LayoutGrid, Search, User } from "lucide-react";
const items = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/shop", label: "Shop", Icon: LayoutGrid },
  { href: "/search", label: "Search", Icon: Search },
  { href: "/wishlist", label: "Wishlist", Icon: Heart },
  { href: "/account", label: "Account", Icon: User },
];
export function BottomNav() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-(--z-sticky) border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden print:hidden" aria-label="Main">
      <div className="grid grid-cols-5">
        {items.map(({ href, label, Icon }) => (
          <Link key={label} href={href} aria-current={isActive(href) ? "page" : undefined}
            className={`flex min-h-11 flex-col items-center justify-center gap-0.5 py-2 text-[11px] focus-visible:outline-2 focus-visible:outline-ring ${isActive(href) ? "font-bold" : "font-medium text-muted-foreground"}`}>
            <Icon size={20} />{label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
