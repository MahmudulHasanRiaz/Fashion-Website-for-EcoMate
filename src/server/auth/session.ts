import { headers } from "next/headers";
import { getAuth, STAFF_ROLES, type StaffRole } from "./auth";

export async function getSession() {
  return getAuth().api.getSession({ headers: await headers() });
}
/** Returns the staff user or null. Role order: owner > manager > staff. */
export async function requireStaff(minRole: StaffRole = "staff") {
  const session = await getSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session || !role) return null;
  const rank = (r: string) => STAFF_ROLES.indexOf(r as StaffRole);
  if (rank(role) === -1 || rank(role) > rank(minRole)) return null;
  return session.user;
}

/** Page guard: redirects to the dashboard when the role is insufficient. */
export async function requireStaffPage(minRole: StaffRole) {
  const { redirect } = await import("next/navigation");
  const staff = await requireStaff(minRole).catch(() => null);
  if (!staff) redirect("/admin");
  return staff;
}
