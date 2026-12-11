import { describe, expect, it } from "vitest";
import {
  colourImage,
  imageAssignmentValue,
  orderVariantImages,
  parseImageAssignment,
  type ProductImageMeta,
} from "@/features/catalog/variant-images";

const img = (
  id: string,
  colour: string | null = null,
  variantId: string | null = null,
): ProductImageMeta => ({
  id,
  url: `https://cdn.example/${id}.jpg`,
  colour,
  variantId,
});
const ids = (xs: ProductImageMeta[]) => xs.map((x) => x.id);

// Merchant order interleaves colours, as uploads usually arrive.
const gallery = [
  img("red-1", "Red"),
  img("blue-1", "Blue"),
  img("shared-1"),
  img("red-2", "Red"),
  img("blue-2", "Blue"),
  img("shared-2"),
];
const variants = [
  { id: "v-red-m", externalId: "ext-red-m", colour: "Red" },
  { id: "v-red-l", externalId: "ext-red-l", colour: "Red" },
  { id: "v-blue-m", externalId: "ext-blue-m", colour: "Blue" },
];

describe("orderVariantImages", () => {
  it("brings the selected colour first, then shared, then other colours", () => {
    expect(ids(orderVariantImages(gallery, { colour: "Blue" }, variants))).toEqual([
      "blue-1",
      "blue-2",
      "shared-1",
      "shared-2",
      "red-1",
      "red-2",
    ]);
  });

  it("keeps merchant order with no selection", () => {
    expect(ids(orderVariantImages(gallery, {}, variants))).toEqual(ids(gallery));
    expect(ids(orderVariantImages(gallery, { colour: null, variantId: null }, variants))).toEqual(
      ids(gallery),
    );
  });

  it("falls back to shared-first when the colour has no linked images", () => {
    expect(ids(orderVariantImages(gallery, { colour: "Green" }, variants))).toEqual([
      "shared-1",
      "shared-2",
      "red-1",
      "blue-1",
      "red-2",
      "blue-2",
    ]);
  });

  it("unlinked gallery (legacy / synced without data) is unchanged", () => {
    const plain = [img("a"), img("b"), img("c")];
    expect(
      ids(orderVariantImages(plain, { colour: "Red", variantId: "v-red-m" }, variants)),
    ).toEqual(["a", "b", "c"]);
  });

  it("exact variant image beats colour-only, which beats same-colour other size", () => {
    const g = [
      img("red-generic", "Red"),
      img("red-l", "Red", "v-red-l"),
      img("shared"),
      img("red-m", "Red", "v-red-m"),
      img("blue", "Blue"),
    ];
    expect(ids(orderVariantImages(g, { colour: "Red", variantId: "v-red-m" }, variants))).toEqual([
      "red-m",
      "red-generic",
      "red-l",
      "shared",
      "blue",
    ]);
  });

  it("matches EcoMate external variant ids from the bridge", () => {
    const g = [img("shared"), img("ext", "Red", "ext-red-l"), img("red", "Red")];
    expect(
      ids(
        orderVariantImages(
          g,
          { colour: "Red", variantId: "v-red-l", variantExternalId: "ext-red-l" },
          variants,
        ),
      ),
    ).toEqual(["ext", "red", "shared"]);
  });

  it("before size is chosen, variant images of the colour rank with colour images", () => {
    const g = [img("shared"), img("red-l", null, "v-red-l"), img("blue", "Blue")];
    // colour resolved through the linked variant even without denormalised colour
    expect(ids(orderVariantImages(g, { colour: "Red" }, variants))).toEqual([
      "red-l",
      "shared",
      "blue",
    ]);
  });

  it("colour matching is case/space-insensitive", () => {
    expect(ids(orderVariantImages(gallery, { colour: " blue " }, variants))[0]).toBe("blue-1");
  });

  it("collapses duplicate URLs keeping the best-ranked copy", () => {
    const dup = { ...img("blue-dup", "Blue"), url: gallery[2]!.url };
    const out = orderVariantImages([gallery[2]!, dup], { colour: "Blue" }, variants);
    expect(ids(out)).toEqual(["blue-dup"]);
  });

  it("never drops images", () => {
    for (const colour of ["Red", "Blue", "Green", null]) {
      expect(orderVariantImages(gallery, { colour }, variants)).toHaveLength(gallery.length);
    }
  });
});

describe("colourImage", () => {
  it("returns the first photo of that colour, else null", () => {
    expect(colourImage(gallery, "Blue", variants)?.id).toBe("blue-1");
    expect(colourImage(gallery, "Green", variants)).toBeNull();
    expect(colourImage([img("a")], "Red", variants)).toBeNull();
  });
});

describe("admin assignment encoding", () => {
  it("round-trips shared / colour / variant, incl. colons in colour names", () => {
    expect(parseImageAssignment("")).toEqual({ kind: "shared" });
    expect(parseImageAssignment(null)).toEqual({ kind: "shared" });
    expect(parseImageAssignment("colour:Deep: Red")).toEqual({
      kind: "colour",
      colour: "Deep: Red",
    });
    expect(parseImageAssignment("variant:abc-123")).toEqual({
      kind: "variant",
      variantId: "abc-123",
    });
    expect(parseImageAssignment("colour:  ")).toEqual({ kind: "shared" });
    expect(imageAssignmentValue({ colour: "Red", variantId: null })).toBe("colour:Red");
    expect(imageAssignmentValue({ colour: "Red", variantId: "v1" })).toBe("variant:v1");
    expect(imageAssignmentValue({ colour: null, variantId: null })).toBe("");
  });
});

import { colourThumbs, variantGalleryImages } from "@/features/catalog/variant-images";

describe("variantGalleryImages (colour-selected main gallery)", () => {
  it("holds only the selected colour's images (1/3 for three reds)", () => {
    const g = [
      img("red-1", "Red"),
      img("blue-1", "Blue"),
      img("shared"),
      img("red-2", "Red"),
      img("red-3", "Red"),
      img("blue-2", "Blue"),
    ];
    expect(ids(variantGalleryImages(g, { colour: "Red" }, variants))).toEqual([
      "red-1",
      "red-2",
      "red-3",
    ]);
  });
  it("exact-size images win over other sizes of the same colour", () => {
    const g = [
      img("red-l", "Red", "v-red-l"),
      img("red-m", "Red", "v-red-m"),
      img("red-generic", "Red"),
    ];
    expect(ids(variantGalleryImages(g, { colour: "Red", variantId: "v-red-m" }, variants))).toEqual(
      ["red-m", "red-generic"],
    );
  });
  it("falls back to shared, then full gallery, when colour is unlinked", () => {
    expect(ids(variantGalleryImages(gallery, { colour: "Green" }, variants))).toEqual([
      "shared-1",
      "shared-2",
    ]);
    const noShared = [img("red-1", "Red"), img("blue-1", "Blue")];
    expect(ids(variantGalleryImages(noShared, { colour: "Green" }, variants))).toEqual([
      "red-1",
      "blue-1",
    ]);
  });
});

describe("colourThumbs (one per colour)", () => {
  it("representative image + per-colour count, null image when unlinked", () => {
    const thumbs = colourThumbs(gallery, ["Red", "Blue", "Green"], variants);
    expect(thumbs.map((t) => [t.colour, t.image?.id ?? null, t.count])).toEqual([
      ["Red", "red-1", 2],
      ["Blue", "blue-1", 2],
      ["Green", null, 2],
    ]);
  });
});
