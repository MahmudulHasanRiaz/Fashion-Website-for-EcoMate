import { AccountPanel } from "@/components/storefront/AccountPanel";
import { containerWide } from "@/components/storefront/recipes";
import { requireStaff } from "@/server/auth/session";
export const dynamic = "force-dynamic";
export default async function AccountPage() {
  // Admin options in the account hub are decided server-side: only a
  // signed-in owner/manager/staff account ever receives isAdmin=true.
  const staff = await requireStaff("staff").catch(() => null);
  return <div className={containerWide}><AccountPanel isAdmin={Boolean(staff)} /></div>;
}
