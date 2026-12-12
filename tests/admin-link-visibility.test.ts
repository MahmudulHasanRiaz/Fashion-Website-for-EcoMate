import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { isAdminPath, publicLink } from "@/lib/admin-link";

describe("admin link visibility (public site)", () => {
  it("recognises admin paths only", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/orders?status=pending")).toBe(true);
    expect(isAdminPath(" /admin/users ")).toBe(true);
    expect(isAdminPath("/administrator")).toBe(false);
    expect(isAdminPath("/shop")).toBe(false);
    expect(isAdminPath("https://example.com/admin")).toBe(false);
    expect(isAdminPath("")).toBe(false);
    expect(isAdminPath(null)).toBe(false);
  });

  it("configured links fall back for non-staff, pass for staff", () => {
    expect(publicLink("/admin", false, "/shop")).toBe("/shop");
    expect(publicLink("/admin/settings", false, "/shop")).toBe("/shop");
    expect(publicLink("/admin", true, "/shop")).toBe("/admin");
    expect(publicLink("/shop?sale=1", false, "/shop")).toBe("/shop?sale=1");
    expect(publicLink("", false, "/shop")).toBe("/shop");
    expect(publicLink(null, true, "/shop")).toBe("/shop");
  });

  it("every hardcoded /admin link on public surfaces is staff-gated", () => {
    const roots = ["src/components/storefront", "src/app/(storefront)"];
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith(".tsx")) {
          const src = readFileSync(p, "utf8");
          if (!src.includes('"/admin')) continue;
          // Only the drawer (isAdmin prop) and account hub (staff =
          // server isAdmin prop) may carry an admin link, both gated.
          const gated =
            (p.endsWith("Header.tsx") && src.includes("{isAdmin && (")) ||
            (p.endsWith("AccountPanel.tsx") &&
              src.includes("const staff = isAdmin && Boolean(user)") &&
              src.includes("...(staff ?") &&
              src.includes("{staff ? ("));
          if (!gated) offenders.push(p);
        }
      }
    };
    roots.forEach(walk);
    expect(offenders).toEqual([]);
  });

  it("staff decision is server-side on layout + account page", () => {
    const layout = readFileSync("src/app/(storefront)/layout.tsx", "utf8");
    expect(layout).toContain('requireStaff("staff")');
    expect(layout).toContain("isAdmin={Boolean(staff)}");
    const account = readFileSync("src/app/(storefront)/account/page.tsx", "utf8");
    expect(account).toContain('requireStaff("staff")');
    expect(account).toContain("isAdmin={Boolean(staff)}");
    const panel = readFileSync("src/components/storefront/AccountPanel.tsx", "utf8");
    expect(panel).not.toContain("isStaffRole(user?.role)");
  });
});
