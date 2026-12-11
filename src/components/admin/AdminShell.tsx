import Link from "next/link";
import { BarChart3, Boxes, FileText, FolderTree, LayoutDashboard, Megaphone, PlugZap, Settings, ShieldCheck, ShoppingCart, Users } from "lucide-react";
const items = [
  { href: "/admin", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/admin/orders", label: "Orders", Icon: ShoppingCart },
  { href: "/admin/products", label: "Products", Icon: Boxes },
  { href: "/admin/customers", label: "Customers", Icon: Users },
  { href: "/admin/taxonomy", label: "Categories", Icon: FolderTree },
  { href: "/admin/content", label: "Content", Icon: FileText },
  { href: "/admin/marketing", label: "Marketing", Icon: Megaphone },
  { href: "/admin/users", label: "Users", Icon: ShieldCheck },
  { href: "/admin/reports", label: "Reports", Icon: BarChart3 },
  { href: "/admin/connection", label: "EcoMate", Icon: PlugZap },
  { href: "/admin/settings", label: "Settings", Icon: Settings },
];
export function AdminShell({ children, notice }: { children: React.ReactNode; notice?: string }) {
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-border p-4 md:flex">
        <p className="px-2 text-base font-bold">Store Admin</p>
        <nav className="mt-6 flex flex-col gap-1 text-sm">
          {items.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className="flex items-center gap-2.5 rounded-md px-2 py-2 font-medium hover:bg-surface"><Icon size={17} />{label}</Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        {notice ? <p className="bg-accent px-4 py-2 text-center text-sm font-medium text-white">{notice}</p> : null}
        <main className="mx-auto max-w-6xl p-4 pb-24 md:p-6 md:pb-6">{children}</main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="grid grid-cols-5">
          {items.slice(0, 5).map(({ href, label, Icon }) => (
            <Link key={href} href={href} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium"><Icon size={19} />{label}</Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
