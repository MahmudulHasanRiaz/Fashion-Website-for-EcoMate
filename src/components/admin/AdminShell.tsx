"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3, Boxes, ExternalLink, FileText, FolderTree, LayoutDashboard, LogOut,
  Image as ImageIcon, Megaphone, MoreHorizontal, PlugZap, Settings, ShieldCheck, ShoppingCart, Users, X,
} from "lucide-react";
import { authClient } from "@/server/auth/client";
import { adminSectionsForRole, canAccessAdminSection, requiredRoleForAdminPath } from "@/lib/admin-list";
import { confirmLeaveUnsaved, UnsavedChangesDialog } from "./guarded-form";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { skipLinkCls } from "@/components/ui/classes";
import { BrandIcon, BrandLogo } from "@/components/brand/BrandLogo";
import type { BrandLogoSettings } from "@/theme/logo";


const ICONS: Record<string, typeof LayoutDashboard> = {
  "/admin": LayoutDashboard, "/admin/orders": ShoppingCart, "/admin/products": Boxes,
  "/admin/customers": Users, "/admin/taxonomy": FolderTree, "/admin/content": FileText,
  "/admin/media": ImageIcon, "/admin/marketing": Megaphone, "/admin/users": ShieldCheck,
  "/admin/audit": FileText, "/admin/reports": BarChart3, "/admin/connection": PlugZap,
  "/admin/settings": Settings,
};

export interface AdminUser { name: string; email: string; role: string }

export function AdminShell({ children, notice, user, storeName = "Store Admin", brand }: {
  children: React.ReactNode; notice?: string; user?: AdminUser;
  storeName?: string; brand?: BrandLogoSettings;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
  // Role-aware nav: sections the role cannot open are not shown at all
  // (no silent bounce to the dashboard). Unknown role = staff (least privilege).
  const items = adminSectionsForRole(user?.role).map((s) => ({ ...s, Icon: ICONS[s.href] ?? FileText }));
  const primary = items.slice(0, 4);
  const more = items.slice(4);
  const requiredRole = requiredRoleForAdminPath(pathname ?? "");
  const forbidden = requiredRole !== null && !canAccessAdminSection(user?.role, requiredRole);
  const moreActive = more.some((i) => isActive(i.href));

  async function signOut() {
    if (!(await confirmLeaveUnsaved())) return;
    setSigningOut(true);
    try {
      await authClient.signOut();
    } catch { /* session cookie may already be gone — still leave admin */ }
    router.push("/admin/login");
    router.refresh();
  }

  const identity = user ? (
    <div className="min-w-0 px-2">
      <p className="truncate text-sm font-semibold" title={user.name}>{user.name}</p>
      <p className="truncate text-xs text-muted-foreground" title={user.email}>{user.email}</p>
      <p className="truncate text-xs capitalize text-muted-foreground">{user.role}</p>
    </div>
  ) : null;

  return (
    <div className="flex min-h-screen">
      <UnsavedChangesDialog />
      <aside className="sticky top-0 hidden h-svh w-16 overflow-y-auto shrink-0 flex-col border-r border-border p-2 md:flex lg:w-56 lg:p-4 print:hidden">
        <Link href="/admin" title={storeName} aria-label={`${storeName} admin`}
          className="flex min-h-10 items-center justify-center rounded-md px-1 focus-visible:outline-2 focus-visible:outline-ring lg:justify-start lg:px-2">
          {brand ? (<>
            <span className="lg:hidden"><BrandIcon storeName={storeName} brand={brand} /></span>
            <span className="hidden min-w-0 lg:block"><BrandLogo storeName={storeName} brand={brand} size="admin" /></span>
          </>) : <span className="truncate text-base font-bold">{storeName}</span>}
        </Link>
        <nav className="mt-4 flex flex-col gap-0.5 text-sm" aria-label="Admin">
          {items.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined}
              title={label}
              className={`flex min-h-11 items-center justify-center gap-2.5 rounded-md px-2 py-2 font-medium focus-visible:outline-2 focus-visible:outline-ring lg:min-h-10 lg:justify-start lg:py-1.5 ${isActive(href) ? "bg-surface font-semibold shadow-[inset_3px_0_0_var(--accent)]" : "hover:bg-surface"}`}>
              <Icon size={17} className="shrink-0" /><span className="hidden truncate lg:inline">{label}</span>
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-1 border-t border-border pt-3">
          <Link href="/" title="View store" className="flex min-h-11 items-center justify-center gap-2.5 rounded-md px-2 py-2 text-sm font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring lg:min-h-10 lg:justify-start lg:py-1.5">
            <ExternalLink size={17} className="shrink-0" /><span className="hidden lg:inline">View store</span>
          </Link>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        {user && (
          <div className="sticky top-0 z-(--z-sticky) flex items-center justify-between gap-3 border-b border-border bg-background/95 px-3 py-1.5 backdrop-blur print:hidden sm:px-4 md:justify-end md:px-6">
            <span className="min-w-0 truncate text-sm font-bold md:hidden">{storeName}</span>
            <div className="relative shrink-0">
              <button type="button" onClick={() => setAccountOpen((v) => !v)} aria-expanded={accountOpen}
                aria-haspopup="menu" aria-label={`Account: ${user.name}`}
                className="flex min-h-10 items-center gap-2 rounded-full border border-border-strong py-0.5 pl-0.5 pr-3 hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-brand-foreground">
                  {user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?"}
                </span>
                <span className="max-w-32 truncate text-sm font-semibold">{user.name}</span>
              </button>
              {accountOpen && (
                <>
                  <button aria-label="Close account menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setAccountOpen(false)} />
                  <div role="menu" className="absolute right-0 z-20 mt-2 w-64 rounded-lg border border-border bg-background p-3 shadow-lg">
                    {identity}
                    <div className="mt-3 grid gap-1 border-t border-border pt-3 text-sm">
                      <Link href="/account" role="menuitem" onClick={() => setAccountOpen(false)}
                        className="flex min-h-10 items-center rounded-md px-2 font-medium hover:bg-surface">My profile</Link>
                      <Link href="/admin/settings" role="menuitem" onClick={() => setAccountOpen(false)}
                        className="flex min-h-10 items-center rounded-md px-2 font-medium hover:bg-surface">Settings</Link>
                    </div>
                    <p className="mb-1.5 mt-3 px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Appearance</p>
                    <ThemeToggle variant="segmented" />
                    <button type="button" role="menuitem" onClick={signOut} disabled={signingOut}
                      className="mt-3 flex min-h-10 w-full items-center gap-2 rounded-md border-t border-border px-2 pt-3 text-left text-sm font-medium hover:bg-surface disabled:opacity-60">
                      <LogOut size={16} aria-hidden />{signingOut ? "Signing out..." : "Sign out"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
        {notice ? <div className="bg-warning-surface print:hidden"><p className="mx-auto max-w-6xl px-3 xl:max-w-[80rem] 2xl:max-w-[88rem] py-2 text-center text-sm font-medium sm:px-4 md:px-6">{notice}</p></div> : null}
        <a href="#admin-main" className={skipLinkCls}>Skip to content</a>
        <main id="admin-main" tabIndex={-1} className="mx-auto min-w-0 max-w-6xl overflow-x-clip xl:max-w-[80rem] 2xl:max-w-[88rem] [overflow-wrap:anywhere] p-3 pb-[calc(4.75rem+env(safe-area-inset-bottom))] sm:p-4 md:p-6 md:pb-6 print:max-w-none print:p-0">
          {forbidden ? (
            <div className="mx-auto mt-10 max-w-md rounded-lg border border-border bg-surface-raised p-5 text-center">
              <h1 className="text-base font-bold tracking-tight">No access to this section</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Your role ({user?.role ?? "staff"}) cannot open this page. It needs the {requiredRole} role or above.
                Ask the store owner if you need access.
              </p>
              <Link href="/admin" className="mt-4 inline-flex min-h-11 items-center rounded-md bg-accent px-4 text-sm font-semibold text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring">
                Back to dashboard
              </Link>
            </div>
          ) : children}
        </main>
      </div>
      {/* Mobile: 4 primary sections + More sheet with the remaining 7,
          view-store — every section reachable. Account lives in the top-corner widget. */}
      {moreOpen && (
        <div className="fixed inset-0 z-(--z-drawer) md:hidden print:hidden" role="dialog" aria-modal="true" aria-label="More admin sections">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/50" onClick={() => setMoreOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85svh] overflow-y-auto rounded-t-lg bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-3">
              <p className="font-bold">More</p>
              <button aria-label="Close" onClick={() => setMoreOpen(false)}
                className="grid min-h-11 min-w-11 place-items-center rounded-md hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                <X size={19} />
              </button>
            </div>
            <nav className="mt-3 grid grid-cols-2 gap-1 text-sm" aria-label="More admin sections">
              {more.map(({ href, label, Icon }) => (
                <Link key={href} href={href} onClick={() => setMoreOpen(false)}
                  aria-current={isActive(href) ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-2.5 rounded-md px-3 py-2.5 font-medium focus-visible:outline-2 focus-visible:outline-ring ${isActive(href) ? "bg-surface font-semibold shadow-[inset_3px_0_0_var(--accent)]" : "hover:bg-surface"}`}>
                  <Icon size={17} className="shrink-0" /><span className="min-w-0 truncate">{label}</span>
                </Link>
              ))}
              <Link href="/" onClick={() => setMoreOpen(false)}
                className="flex min-h-11 items-center gap-2.5 rounded-md px-3 py-2.5 font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                <ExternalLink size={17} className="shrink-0" /><span className="min-w-0 truncate">View store</span>
              </Link>
                </nav>
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-(--z-sticky) border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden print:hidden" aria-label="Admin quick links">
        <div className="grid gap-1 px-1 py-1" style={{ gridTemplateColumns: `repeat(${primary.length + (more.length ? 1 : 0)}, minmax(0, 1fr))` }}>
          {primary.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined}
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md py-1.5 text-[11px] leading-none focus-visible:outline-2 focus-visible:outline-ring ${isActive(href) ? "bg-surface font-bold" : "font-medium text-muted-foreground"}`}>
              <Icon size={19} />{label}
            </Link>
          ))}
          {more.length > 0 && (
          <button type="button" onClick={() => setMoreOpen(true)} aria-expanded={moreOpen}
            className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md py-1.5 text-[11px] leading-none focus-visible:outline-2 focus-visible:outline-ring ${moreActive ? "bg-surface font-bold" : "font-medium text-muted-foreground"}`}>
            <MoreHorizontal size={19} />More
          </button>
          )}
        </div>
      </nav>
    </div>
  );
}
