import { describe, expect, it } from "vitest";
import { formatBdPhoneNational, isValidBdPhone, normalizePhone, parseBdPhone } from "@/lib/phone";

const CANONICAL = "+8801712345678";

describe("BD phone normalisation (EcoMate parity)", () => {
  it.each([
    "01712345678",
    "+8801712345678",
    "8801712345678",
    "1712345678", // bare, no trunk 0
    "01712-345678",
    "01712 345 678",
    "+880 1712-345678",
    "(01712) 345678",
    "01712.345.678",
    " 01712345678 ",
    "০১৭১২৩৪৫৬৭৮", // Bangla digits
    "+৮৮০১৭১২৩৪৫৬৭৮",
  ])("accepts %s", (input) => {
    expect(parseBdPhone(input)).toBe(CANONICAL);
    expect(isValidBdPhone(input)).toBe(true);
    expect(normalizePhone(input)).toBe(CANONICAL);
  });

  it("accepts every operator prefix 013-019", () => {
    for (const p of ["013", "014", "015", "016", "017", "018", "019"])
      expect(isValidBdPhone(`${p}12345678`)).toBe(true);
  });

  it.each([
    "",
    "0171234567", // short
    "017123456789", // long
    "01212345678", // invalid operator prefix
    "01012345678",
    "0212345678", // landline
    "+8801212345678",
    "880171234567", // short intl
    "+88017123456789", // long intl
    "abcdefghijk",
    "01712abc678",
    "+14155552671", // non-BD
    "008801712345678",
  ])("rejects %s", (input) => {
    expect(parseBdPhone(input)).toBeNull();
    expect(isValidBdPhone(input)).toBe(false);
  });

  it("same number in any format normalises identically (blocked/tracking match)", () => {
    const forms = ["01712345678", "+8801712345678", "880 1712 345678", "1712345678", "০১৭১২-৩৪৫৬৭৮"];
    expect(new Set(forms.map(normalizePhone)).size).toBe(1);
  });

  it("national display form", () => {
    expect(formatBdPhoneNational("+8801712345678")).toBe("01712345678");
    expect(formatBdPhoneNational("1712345678")).toBe("01712345678");
  });
});
