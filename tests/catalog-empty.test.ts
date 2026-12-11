import { describe, expect, it } from "vitest";
import { subtreeIds } from "@/server/catalog/queries";

// Regression: homepage/shop 500'd on a fresh Hostinger (MariaDB) deploy
// because category counts used a correlated recursive CTE. Subtrees are now
// resolved in JS; these cover the empty-store and nesting cases.
describe("subtreeIds", () => {
  it("empty catalogue: root alone, no crash", () => {
    expect(subtreeIds([], "root")).toEqual(["root"]);
  });
  it("includes descendants at every depth, excludes siblings", () => {
    const cats = [
      { id: "women", parentId: null },
      { id: "dresses", parentId: "women" },
      { id: "summer", parentId: "dresses" },
      { id: "men", parentId: null },
    ];
    expect(subtreeIds(cats, "women").sort()).toEqual(["dresses", "summer", "women"]);
    expect(subtreeIds(cats, "men")).toEqual(["men"]);
  });
  it("cycle in parent data terminates", () => {
    const cats = [
      { id: "a", parentId: "b" },
      { id: "b", parentId: "a" },
    ];
    expect(subtreeIds(cats, "a").sort()).toEqual(["a", "b"]);
  });
});
