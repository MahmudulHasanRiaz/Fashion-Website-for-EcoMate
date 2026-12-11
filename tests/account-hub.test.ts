import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFERENCES, initials, isActiveOrder, isStaffRole,
  nextDefaultId, parsePreferences, passwordChangeError, planReorder,
  reorderSummary, roleLabel, serializePreferences, sortAddresses, statusTone,
  type ReorderItem,
} from "../src/app/(storefront)/account/logic";

const item = (over: Partial<ReorderItem> = {}): ReorderItem => ({
  variantId: "v1", productId: "p1", slug: "tee", name: "Tee", sku: "TEE-M",
  size: "M", colour: "Black", price: 50000, qty: 1, image: "", available: true,
  ...over,
});

describe("account hub initials / roles", () => {
  it("uses first + last name initials, unicode-safe", () => {
    expect(initials("Mahmudul Hasan Riaz")).toBe("MR");
    expect(initials("  Ayesha  ")).toBe("A");
    expect(initials("রিয়া আক্তার")).toBe("রআ");
  });
  it("falls back to email, then ?", () => {
    expect(initials("", "john.doe@example.com")).toBe("JD");
    expect(initials(null, null)).toBe("?");
    expect(initials("   ", "")).toBe("?");
  });
  it("staff roles only", () => {
    expect(isStaffRole("owner")).toBe(true);
    expect(isStaffRole("staff")).toBe(true);
    expect(isStaffRole("customer")).toBe(false);
    expect(isStaffRole(undefined)).toBe(false);
    expect(roleLabel("manager")).toBe("Manager");
    expect(roleLabel("customer")).toBeNull();
  });
});

describe("order status helpers", () => {
  it("tones every known status, unknown stays neutral", () => {
    expect(statusTone("delivered")).toBe("success");
    expect(statusTone("shipped")).toBe("info");
    expect(statusTone("pending")).toBe("warning");
    expect(statusTone("cancelled")).toBe("danger");
    expect(statusTone("mystery")).toBe("neutral");
  });
  it("active = still moving", () => {
    expect(isActiveOrder("processing")).toBe(true);
    expect(isActiveOrder("delivered")).toBe(false);
    expect(isActiveOrder("refunded")).toBe(false);
  });
});

describe("variant-safe reorder", () => {
  it("adds exact variants, merges duplicates, caps qty at 99", () => {
    const plan = planReorder([
      item({ qty: 60 }), item({ qty: 60 }),
      item({ variantId: "v2", sku: "TEE-L", size: "L", qty: 2 }),
    ]);
    expect(plan.addable).toHaveLength(2);
    expect(plan.addable[0]?.qty).toBe(99);
    expect(plan.unavailable).toHaveLength(0);
  });
  it("never substitutes: unavailable / deleted variant / missing slug are skipped", () => {
    const plan = planReorder([
      item({ available: false }),
      item({ variantId: null }),
      item({ slug: null }),
      item({ variantId: "v9", sku: "OK" }),
    ]);
    expect(plan.addable.map((i) => i.sku)).toEqual(["OK"]);
    expect(plan.unavailable).toHaveLength(3);
  });
  it("summary is honest about skipped items", () => {
    expect(reorderSummary(planReorder([item({ qty: 2 })])))
      .toBe("2 items added to your bag.");
    expect(reorderSummary(planReorder([item(), item({ available: false })])))
      .toContain("1 item is no longer available");
    expect(reorderSummary(planReorder([item({ available: false })])))
      .toContain("None of these items");
    expect(reorderSummary(planReorder([]))).toContain("no items");
  });
});

describe("preferences persistence", () => {
  it("round-trips", () => {
    const prefs = { orderUpdates: false, offers: true, backInStock: true };
    expect(parsePreferences(serializePreferences(prefs))).toEqual(prefs);
  });
  it("junk and partial data fall back per-field", () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences("not json")).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences('{"offers":true,"orderUpdates":"yes"}')).toEqual({
      ...DEFAULT_PREFERENCES, offers: true,
    });
  });
});

describe("address ordering / default promotion", () => {
  const list = [
    { id: "a", isDefault: false, updatedAt: "2026-01-01" },
    { id: "b", isDefault: true, updatedAt: "2025-01-01" },
    { id: "c", isDefault: false, updatedAt: "2026-06-01" },
  ];
  it("default first, then newest", () => {
    expect(sortAddresses(list).map((a) => a.id)).toEqual(["b", "c", "a"]);
  });
  it("promotes newest survivor only when default was removed", () => {
    expect(nextDefaultId(list, "b")).toBe("c");
    expect(nextDefaultId(list, "a")).toBeNull();
    expect(nextDefaultId([{ id: "x", isDefault: true }], "x")).toBeNull();
  });
});

describe("password change validation", () => {
  it("rejects empty current, short, same, mismatched", () => {
    expect(passwordChangeError("", "longenough", "longenough")).toMatch(/current/);
    expect(passwordChangeError("oldpass1", "short", "short")).toMatch(/at least 8/);
    expect(passwordChangeError("samepass1", "samepass1", "samepass1")).toMatch(/different/);
    expect(passwordChangeError("oldpass1", "newpass12", "newpass13")).toMatch(/do not match/);
    expect(passwordChangeError("oldpass1", "newpass12", "newpass12")).toBeNull();
  });
});
