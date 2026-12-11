"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3, Boxes, ExternalLink, FileText, FolderTree, LayoutDashboard, LogOut,
  Megaphone, MoreHorizontal, PlugZap, Settings, ShieldCheck, ShoppingCart, Users, X,
} from "lucide-react";
import { authClient } from "@/server/auth/client";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const items = [
  { href: "/admin", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/admin/orders", label: "Orders", Icon: ShoppingCart },
  { href: "/admin/products", label: "Products", Icon: Boxes },
  { href: "/admin/customers", label: "Customers", Icon: Users },
  { href: "/admin/taxonomy", label: "Categories", Icon: FolderTree },
  { href: "/admin/content", label: "Content", Icon: FileText },
  { href: "/admin/marketing", label: "Marketing", Icon: Megaphone },
  { href: "/admin/users", label: "Users", Icon: ShieldCheck },
  { href: "/admin/audit", label: "Audit log", Icon: FileText },
  { href: "/admin/reports", label: "Reports", Icon: BarChart3 },
  { href: "/admin/connection", label: "EcoMate", Icon: PlugZap },
  { href: "/admin/settings", label: "Settings", Icon: Settings },
];

export interface AdminUser { name: string; email: string; role: string }

export function AdminShell({ children, notice, user }: {
  children: React.ReactNode; notice?: string; user?: AdminUser;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
  const primary = items.slice(0, 4);
  const more = items.slice(4);
  const moreActive = more.some((i) => isActive(i.href));

  async function signOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
    } catch { /* session cookie may already be gone — still leave admin */ }
    router.push("/admin/login");
    router.refresh();
  }

  const identity = user ? (
    <div className="min-w-0">
      <p className="truncate text-sm font-semibold" title={user.name}>{user.name}</p>
      <p className="break-all text-xs text-muted-foreground" title={user.email}>{user.email}</p>
      <p className="text-xs capitalize text-muted-foreground">{user.role}</p>
    </div>
  ) : null;

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-svh w-16 overflow-y-auto shrink-0 flex-col border-r border-border p-2 md:flex lg:w-56 lg:p-4 print:hidden">
        <p className="px-2 text-center text-base font-bold lg:text-left"><span className="lg:hidden" aria-hidden>S</span><span className="hidden lg:inline">Store Admin</span></p>
        <nav className="mt-6 flex flex-col gap-1 text-sm" aria-label="Admin">
          {items.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined}
              title={label}
              className={`flex min-h-11 items-center justify-center gap-2.5 rounded-md px-2 py-2 font-medium focus-visible:outline-2 focus-visible:outline-ring lg:justify-start ${isActive(href) ? "bg-surface font-semibold shadow-[inset_3px_0_0_var(--accent)]" : "hover:bg-surface"}`}>
              <Icon size={17} /><span className="hidden lg:inline">{label}</span>
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-1 border-t border-border pt-3">
          <div className="hidden lg:block">{identity}</div>
          <Link href="/" title="View store" className="flex min-h-11 items-center justify-center gap-2.5 rounded-md px-2 py-2 text-sm font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring lg:justify-start">
            <ExternalLink size={17} /><span className="hidden lg:inline">View store</span>
          </Link>
          <div className="flex min-h-11 items-center justify-center gap-2.5 px-2 text-sm font-medium lg:justify-start">
            <ThemeToggle /><span className="hidden lg:inline">Appearance</span>
          </div>
          <button type="button" onClick={signOut} disabled={signingOut}
            title="Sign out"
            className="flex min-h-11 w-full items-center justify-center gap-2.5 rounded-md px-2 py-2 text-left text-sm font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60 lg:justify-start">
            <LogOut size={17} /><span className="hidden lg:inline">{signingOut ? "Signing out..." : "Sign out"}</span>
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        {notice ? <p className="bg-warning-surface px-4 py-2 text-center text-sm font-medium print:hidden">{notice}</p> : null}
        <main className="mx-auto max-w-6xl p-3 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:p-4 md:p-6 md:pb-6 print:max-w-none print:p-0">{children}</main>
      </div>
      {/* Mobile: 4 primary sections + More sheet with the remaining 7,
          view-store, identity and sign-out — every section reachable. */}
      {moreOpen && (
        <div className="fixed inset-0 z-(--z-drawer) md:hidden print:hidden" role="dialog" aria-modal="true" aria-label="More admin sections">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/50" onClick={() => setMoreOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85svh] overflow-y-auto rounded-t-2xl bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-3">
              {identity ?? <p className="font-bold">Store Admin</p>}
              <button aria-label="Close" onClick={() => setMoreOpen(false)}
                className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                <X size={19} />
              </button>
            </div>
            <nav className="mt-3 grid grid-cols-2 gap-1 text-sm" aria-label="More admin sections">
              {more.map(({ href, label, Icon }) => (
                <Link key={href} href={href} onClick={() => setMoreOpen(false)}
                  aria-current={isActive(href) ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-2.5 rounded-md px-3 py-2.5 font-medium focus-visible:outline-2 focus-visible:outline-ring ${isActive(href) ? "bg-surface font-semibold" : "hover:bg-surface"}`}>
                  <Icon size={17} />{label}
                </Link>
              ))}
              <Link href="/" onClick={() => setMoreOpen(false)}
                className="flex min-h-11 items-center gap-2.5 rounded-md px-3 py-2.5 font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                <ExternalLink size={17} />View store
              </Link>
              <button type="button" onClick={signOut} disabled={signingOut}
                className="flex min-h-11 items-center gap-2.5 rounded-md px-3 py-2.5 text-left font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60">
                <LogOut size={17} />{signingOut ? "Signing out..." : "Sign out"}
              </button>
            </nav>
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-(--z-sticky) border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden print:hidden" aria-label="Admin">
        <div className="grid grid-cols-5">
          {primary.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined}
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 py-2 text-[11px] focus-visible:outline-2 focus-visible:outline-ring ${isActive(href) ? "font-bold" : "font-medium text-muted-foreground"}`}>
              <Icon size={19} />{label}
            </Link>
          ))}
          <button type="button" onClick={() => setMoreOpen(true)} aria-expanded={moreOpen}
            className={`flex min-h-11 flex-col items-center justify-center gap-0.5 py-2 text-[11px] focus-visible:outline-2 focus-visible:outline-ring ${moreActive ? "font-bold" : "font-medium text-muted-foreground"}`}>
            <MoreHorizontal size={19} />More
          </button>
        </div>
      </nav>
    </div>
  );
}
