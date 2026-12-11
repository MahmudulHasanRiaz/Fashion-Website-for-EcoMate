import { describe, expect, it } from "vitest";
import {
  DISTRICTS,
  THANAS,
  canonicalThana,
  thanasForDistrict,
} from "@/features/checkout/districts";
import { validateCheckout } from "@/features/checkout/validation";

describe("BD district -> thana/upazila data", () => {
  it("covers all 64 districts, each with a sane thana list", () => {
    expect(DISTRICTS).toHaveLength(64);
    expect(new Set(DISTRICTS).size).toBe(64);
    expect(Object.keys(THANAS).sort()).toEqual([...DISTRICTS].sort());
    for (const district of DISTRICTS) {
      const list = THANAS[district];
      // Smallest districts (Meherpur/Narail) have 3 upazilas; the
      // largest list (Dhaka metro + upazilas) stays well under 60.
      expect(list.length, district).toBeGreaterThanOrEqual(3);
      expect(list.length, district).toBeLessThanOrEqual(60);
      expect(new Set(list.map((t) => t.toLowerCase())).size, district).toBe(list.length);
      for (const thana of list) expect(thana.trim(), district).toBe(thana);
    }
  });

  it("includes every upazila (496) plus metropolitan thanas", () => {
    const total = Object.values(THANAS).reduce((sum, list) => sum + list.length, 0);
    expect(total).toBeGreaterThanOrEqual(496);
  });

  it("non-Dhaka districts have real lists (the reported bug)", () => {
    expect(thanasForDistrict("Tangail")).toContain("Mirzapur");
    expect(thanasForDistrict("Cox's Bazar")).toContain("Teknaf");
    expect(thanasForDistrict("Bandarban")).toContain("Thanchi");
    expect(thanasForDistrict("Meherpur")).toEqual(
      expect.arrayContaining(["Gangni", "Meherpur Sadar", "Mujibnagar"]),
    );
    expect(thanasForDistrict("Dhaka")).toEqual(
      expect.arrayContaining(["Mirpur", "Savar", "Dhamrai", "Keraniganj"]),
    );
    expect(thanasForDistrict("Chattogram")).toEqual(
      expect.arrayContaining(["Hathazari", "Kotwali", "Patiya"]),
    );
  });

  it("lookup is case/space-insensitive and canonicalises spelling", () => {
    expect(thanasForDistrict(" tangail ")).toEqual(THANAS.Tangail);
    expect(thanasForDistrict("Atlantis")).toEqual([]);
    expect(thanasForDistrict("")).toEqual([]);
    expect(canonicalThana("Tangail", " mirzapur ")).toBe("Mirzapur");
    expect(canonicalThana("Tangail", "Savar")).toBeNull();
    expect(canonicalThana("Dhaka", "mirpur")).toBe("Mirpur");
  });

  it("checkout validation rejects a thana from another district", () => {
    const base = {
      name: "Test",
      phone: "01712345678",
      district: "Tangail",
      address: "House 1",
      districtRequired: true,
      thanaRequired: true,
      payment: "cod" as const,
      hasGateway: false,
      transactionId: "",
      senderNumber: "",
    };
    expect(validateCheckout({ ...base, thana: "Mirzapur" }).thana).toBeUndefined();
    expect(validateCheckout({ ...base, thana: "Savar" }).thana).toBeTruthy();
    expect(validateCheckout({ ...base, thana: "" }).thana).toBeTruthy();
  });
});
