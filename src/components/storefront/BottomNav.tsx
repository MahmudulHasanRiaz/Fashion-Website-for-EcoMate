import Link from "next/link";
import { Heart, Home, LayoutGrid, Search, User } from "lucide-react";
const items = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/shop", label: "Shop", Icon: LayoutGrid },
  { href: "/search", label: "Search", Icon: Search },
  { href: "/wishlist", label: "Wishlist", Icon: Heart },
  { href: "/account", label: "Account", Icon: User },
];
export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="grid grid-cols-5">
        {items.map(({ href, label, Icon }) => (
          <Link key={label} href={href} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium">
            <Icon size={20} />{label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
