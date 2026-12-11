import Link from "next/link";
import { ThemeToggle } from "@/components/ui/theme-toggle";
export const metadata = { robots: { index: false, follow: false }, title: "Admin sign in" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <header className="mx-auto flex min-h-14 w-full max-w-7xl items-center justify-between px-4">
        <Link href="/" className="truncate text-base font-bold focus-visible:outline-2 focus-visible:outline-ring">Store Admin</Link>
        <span className="flex items-center gap-2 text-sm font-medium"><ThemeToggle />Appearance</span>
      </header>
      {children}
    </div>
  );
}
