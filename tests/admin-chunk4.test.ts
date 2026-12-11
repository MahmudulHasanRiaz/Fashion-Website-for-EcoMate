import { describe, expect, it } from "vitest";
import {
  CONTENT_LINK_DESTINATIONS, adminSectionsForRole, canAccessAdminSection,
  filterRows, loadMoreWindow, matchesQuery, normalizeContentLink,
  paginateSlice, requiredRoleForAdminPath,
} from "@/lib/admin-list";

describe("role-aware admin nav", () => {
  it("staff sees only sections they can open (no bouncing nav)", () => {
    expect(adminSectionsForRole("staff").map((s) => s.href)).toEqual([
      "/admin", "/admin/orders", "/admin/products", "/admin/marketing",
    ]);
  });
  it("manager adds catalogue/content/customers/media/reports, not owner sections", () => {
    const hrefs = adminSectionsForRole("manager").map((s) => s.href);
    expect(hrefs).toContain("/admin/taxonomy");
    expect(hrefs).toContain("/admin/customers");
    expect(hrefs).toContain("/admin/media");
    expect(hrefs).not.toContain("/admin/settings");
    expect(hrefs).not.toContain("/admin/users");
    expect(hrefs).not.toContain("/admin/connection");
    expect(hrefs).not.toContain("/admin/audit");
  });
  it("owner sees all 13 sections; unknown role falls back to staff", () => {
    expect(adminSectionsForRole("owner")).toHaveLength(13);
    expect(adminSectionsForRole(undefined).map((s) => s.href))
      .toEqual(adminSectionsForRole("staff").map((s) => s.href));
    expect(adminSectionsForRole("customer")).toHaveLength(4);
  });
  it("canAccessAdminSection respects owner > manager > staff", () => {
    expect(canAccessAdminSection("owner", "manager")).toBe(true);
    expect(canAccessAdminSection("manager", "owner")).toBe(false);
    expect(canAccessAdminSection("staff", "staff")).toBe(true);
    expect(canAccessAdminSection(null, "manager")).toBe(false);
  });
  it("requiredRoleForAdminPath covers sections and stricter sub-pages", () => {
    expect(requiredRoleForAdminPath("/admin")).toBe("staff");
    expect(requiredRoleForAdminPath("/admin/settings")).toBe("owner");
    expect(requiredRoleForAdminPath("/admin/taxonomy")).toBe("manager");
    expect(requiredRoleForAdminPath("/admin/products")).toBe("staff");
    expect(requiredRoleForAdminPath("/admin/products/new")).toBe("manager");
    expect(requiredRoleForAdminPath("/admin/products/abc")).toBe("manager");
    expect(requiredRoleForAdminPath("/admin/orders/FS-1/invoice")).toBe("manager");
    expect(requiredRoleForAdminPath("/admin/orders/FS-1")).toBe("staff");
    expect(requiredRoleForAdminPath("/shop")).toBeNull();
  });
});

describe("content link normalisation", () => {
  it("accepts relative store paths, including bare paths", () => {
    expect(normalizeContentLink("/shop")).toEqual({ value: "/shop", error: null });
    expect(normalizeContentLink("shop")).toEqual({ value: "/shop", error: null });
    expect(normalizeContentLink("  /shop?sale=1  ")).toEqual({ value: "/shop?sale=1", error: null });
    expect(normalizeContentLink("/")).toEqual({ value: "/", error: null });
  });
  it("accepts https and bare domains; empty means no link", () => {
    expect(normalizeContentLink("https://example.com/x").value).toBe("https://example.com/x");
    expect(normalizeContentLink("example.com/x").value).toBe("https://example.com/x");
    expect(normalizeContentLink("")).toEqual({ value: null, error: null });
    expect(normalizeContentLink(null)).toEqual({ value: null, error: null });
  });
  it("rejects dangerous or malformed links with an explicit error", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "//evil.com", "http://example.com", "/my shop", "a\\b"]) {
      const r = normalizeContentLink(bad);
      expect(r.value, bad).toBeNull();
      expect(r.error, bad).toBeTruthy();
    }
  });
  it("every picker destination is itself a valid link", () => {
    for (const d of CONTENT_LINK_DESTINATIONS) {
      expect(normalizeContentLink(d.value)).toEqual({ value: d.value, error: null });
    }
  });
});

describe("scale helpers", () => {
  it("matchesQuery / filterRows are case-insensitive across fields", () => {
    expect(matchesQuery("pan", ["Panjabi", null])).toBe(true);
    expect(matchesQuery("xyz", ["Panjabi"])).toBe(false);
    expect(matchesQuery("  ", ["anything"])).toBe(true);
    const rows = [{ name: "Panjabi", slug: "panjabi" }, { name: "Kurti", slug: "kurti" }];
    expect(filterRows(rows, "KUR", (r) => [r.name, r.slug])).toEqual([rows[1]]);
    expect(filterRows(rows, "", (r) => [r.name])).toEqual(rows);
  });
  it("paginateSlice clamps stale pages and handles empty lists", () => {
    const rows = Array.from({ length: 45 }, (_, i) => i);
    expect(paginateSlice(rows, 2, 20)).toEqual({ rows: rows.slice(20, 40), page: 2, total: 45 });
    expect(paginateSlice(rows, 99, 20).page).toBe(3);
    expect(paginateSlice([], 5, 20)).toEqual({ rows: [], page: 1, total: 0 });
  });
  it("loadMoreWindow reveals progressively without overshooting", () => {
    expect(loadMoreWindow(30, 120)).toEqual({ visible: 30, hasMore: true, next: 60 });
    expect(loadMoreWindow(90, 100)).toEqual({ visible: 90, hasMore: true, next: 100 });
    expect(loadMoreWindow(120, 120)).toEqual({ visible: 120, hasMore: false, next: 120 });
    expect(loadMoreWindow(30, 0)).toEqual({ visible: 0, hasMore: false, next: 0 });
    expect(loadMoreWindow(30, 12)).toEqual({ visible: 12, hasMore: false, next: 12 });
  });
});
