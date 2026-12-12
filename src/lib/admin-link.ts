/**
 * Public-site admin-link rule (Boss, 2026-12-12): an admin dashboard
 * link/option on the public website is shown ONLY to a signed-in
 * account with admin-panel access (owner/manager/staff). Guests and
 * customer accounts never see one — including merchant-configured
 * links (announcement, hero, promo, CMS) that happen to point at
 * /admin. The staff decision is always made server-side
 * (requireStaff) and passed down as a boolean; never inferred on
 * the client, so there is no flash for anyone.
 */
export function isAdminPath(link: string | null | undefined): boolean {
  if (!link) return false;
  const path = link.trim().split(/[?#]/)[0] ?? "";
  return path === "/admin" || path.startsWith("/admin/");
}

/** Configured public link, admin-safe: non-staff get the fallback. */
export function publicLink(
  link: string | null | undefined,
  isAdmin: boolean,
  fallback: string,
): string {
  if (!link) return fallback;
  if (isAdminPath(link) && !isAdmin) return fallback;
  return link;
}
