import { AccountPanel } from "@/components/storefront/AccountPanel";
import { containerWide } from "@/components/storefront/recipes";
export const dynamic = "force-dynamic";
export default function AccountPage() {
  return <div className={containerWide}><AccountPanel /></div>;
}
