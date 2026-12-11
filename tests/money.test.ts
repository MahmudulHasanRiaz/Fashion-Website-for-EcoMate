import { describe, expect, it } from "vitest";
import { discountPercent, formatMoney } from "@/lib/money";
describe("money (integer poisha)", () => {
  it("formats whole taka", () => { expect(formatMoney(145000)).toBe("\u09F31,450"); });
  it("formats poisha remainder", () => { expect(formatMoney(145050)).toBe("\u09F31,450.50"); });
  it("discount percent", () => { expect(discountPercent(145000, 189000)).toBe(23); expect(discountPercent(100, 100)).toBeNull(); });
});
