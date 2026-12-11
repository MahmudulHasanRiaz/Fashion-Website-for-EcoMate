import { describe, expect, it } from "vitest";
import type { CartItem } from "@/commerce/cart";
import {
  accountCartKey, cartCount, cartCountCookieValue, mergeCarts, parseCart,
  parseCartCountCookie, parseWishlist, serializeCart,
} from "@/features/cart/cart-storage";
import { compareSizes, sortSizes, sortVariantsBySize } from "@/components/storefront/size-order";

const item = (variantId: string, qty = 1, price = 100000): CartItem => ({
  variantId, productId: `p-${variantId}`, slug: `slug-${variantId}`,
  name: `Product ${variantId}`, sku: `SKU-${variantId}`,
  size: "M", colour: "Black", price: price as CartItem["price"], image: "/demo/x.svg", qty,
});

describe("cart persistence parsing", () => {
  it("round-trips a stored cart (reload survival)", () => {
    const items = [item("v1", 2), item("v2", 1)];
    expect(parseCart(serializeCart(items))).toEqual(items);
    expect(cartCount(parseCart(serializeCart(items)))).toBe(3);
  });

  it("tolerates missing/corrupt payloads without throwing", () => {
    expect(parseCart(null)).toEqual([]);
    expect(parseCart(undefined)).toEqual([]);
    expect(parseCart("")).toEqual([]);
    expect(parseCart("{not json")).toEqual([]);
    expect(parseCart('{"variantId":"v1"}')).toEqual([]);
    expect(parseCart("[null, 42, \"x\"]")).toEqual([]);
  });

  it("drops malformed lines and clamps quantities", () => {
    const raw = JSON.stringify([
      item("v1", 500),
      { variantId: "", productId: "p", price: 100, qty: 1 },
      { variantId: "v2", productId: "p", price: -5, qty: 1 },
      { variantId: "v3", productId: "p", price: 100, qty: 0 },
      { variantId: "v4", productId: "p", price: "100", qty: 1 },
    ]);
    const parsed = parseCart(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ variantId: "v1", qty: 99 });
  });

  it("merges duplicate variant lines in storage", () => {
    const parsed = parseCart(JSON.stringify([item("v1", 60), item("v1", 60), item("v2", 1)]));
    expect(parsed).toHaveLength(2);
    expect(parsed[0]!.qty).toBe(99);
  });

  it("parses wishlist defensively and dedupes", () => {
    expect(parseWishlist('["a","b","a",1,null]')).toEqual(["a", "b"]);
    expect(parseWishlist("nope")).toEqual([]);
    expect(parseWishlist(null)).toEqual([]);
  });
});

describe("guest -> account merge on sign-in", () => {
  it("sums same-variant quantities and keeps guest-only lines", () => {
    const merged = mergeCarts([item("v1", 2), item("v3", 1)], [item("v1", 1), item("v2", 4)]);
    expect(merged.map((i) => [i.variantId, i.qty])).toEqual([["v1", 3], ["v2", 4], ["v3", 1]]);
  });

  it("account line metadata/price wins over the guest copy", () => {
    const guest = [{ ...item("v1", 1, 90000), name: "Old name" }];
    const account = [{ ...item("v1", 1, 100000), name: "New name" }];
    const merged = mergeCarts(guest, account);
    expect(merged[0]).toMatchObject({ name: "New name", price: 100000, qty: 2 });
  });

  it("caps merged quantity at 99 and handles empty sides", () => {
    expect(mergeCarts([item("v1", 80)], [item("v1", 80)])[0]!.qty).toBe(99);
    expect(mergeCarts([], [item("v1")])).toHaveLength(1);
    expect(mergeCarts([item("v1")], [])).toHaveLength(1);
    expect(mergeCarts([], [])).toEqual([]);
  });

  it("does not mutate its inputs", () => {
    const guest = [item("v1", 2)];
    const account = [item("v1", 1)];
    mergeCarts(guest, account);
    expect(guest[0]!.qty).toBe(2);
    expect(account[0]!.qty).toBe(1);
  });

  it("namespaces the account storage key per user", () => {
    expect(accountCartKey("user-1")).toBe("cart:user:user-1");
    expect(accountCartKey("user-1")).not.toBe(accountCartKey("user-2"));
  });
});

describe("badge count cookie mirror", () => {
  it("writes total quantity and parses it back", () => {
    const value = cartCountCookieValue([item("v1", 2), item("v2", 3)]);
    expect(value).toBe("5");
    expect(parseCartCountCookie(value)).toBe(5);
    expect(cartCountCookieValue([])).toBe("0");
  });

  it("rejects junk cookie values", () => {
    expect(parseCartCountCookie(null)).toBe(0);
    expect(parseCartCountCookie(undefined)).toBe(0);
    expect(parseCartCountCookie("abc")).toBe(0);
    expect(parseCartCountCookie("-3")).toBe(0);
    expect(parseCartCountCookie("2.5")).toBe(0);
  });
});

describe("size ordering", () => {
  it("orders apparel sizes S, M, L, XL (not alphabetical)", () => {
    expect(sortSizes(["XL", "L", "S", "M", "XS", "XXL"])).toEqual(["XS", "S", "M", "L", "XL", "XXL"]);
    expect(compareSizes("S", "M")).toBeLessThan(0);
    expect(compareSizes("L", "XL")).toBeLessThan(0);
  });

  it("orders numeric/kids sizes by number and Free last", () => {
    expect(sortSizes(["8Y", "4Y", "6Y"])).toEqual(["4Y", "6Y", "8Y"]);
    expect(sortSizes(["Free", "M"])).toEqual(["M", "Free"]);
  });

  it("sorts variants by size then colour for default selection", () => {
    const variants = [
      { id: "l-black", size: "L", colour: "Black" },
      { id: "s-white", size: "S", colour: "White" },
      { id: "s-black", size: "S", colour: "Black" },
      { id: "m-black", size: "M", colour: "Black" },
    ];
    expect(sortVariantsBySize(variants).map((v) => v.id))
      .toEqual(["s-black", "s-white", "m-black", "l-black"]);
  });
});
