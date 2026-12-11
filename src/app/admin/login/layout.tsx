import Link from "next/link";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { loadStoreConfig } from "@/server/settings/load";
export const metadata = { robots: { index: false, follow: false }, title: "Admin sign in" };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const config = await loadStoreConfig();
  return (
    <div>
      <header className="mx-auto flex min-h-14 w-full max-w-7xl items-center justify-between gap-3 px-4">
        <Link href="/" title={config.storeName} aria-label={config.storeName}
          className="flex min-h-11 min-w-0 items-center rounded-md focus-visible:outline-2 focus-visible:outline-ring">
          <BrandLogo storeName={config.storeName} brand={config.theme} size="admin" />
        </Link>
        <span className="flex shrink-0 items-center gap-2 text-sm font-medium"><ThemeToggle />Appearance</span>
      </header>
      {children}
    </div>
  );
}
