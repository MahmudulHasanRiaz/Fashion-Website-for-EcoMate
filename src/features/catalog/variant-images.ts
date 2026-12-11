/** Smart variant images for the PDP gallery (Boss 2026-12-11).
 *
 *  An image may be linked to a colour (the usual case), to one exact
 *  variant, or to neither (= shared, shown for every variant). Selecting
 *  a colour/variant reorders the gallery — never removes images — so the
 *  chosen variant's photos come first, shared photos next, and other
 *  variants' photos last. With no selection, or a selection that has no
 *  linked images, the merchant's original order is kept (shared-first
 *  fallback is automatic: shared images outrank other colours'). */

export interface ProductImageMeta {
  id: string;
  url: string;
  alt?: string | null;
  /** Colour this image belongs to; null = shared. Denormalised from the
   *  variant when variant-linked, so colour ordering survives variant
   *  deletion/recreation. */
  colour: string | null;
  /** Exact variant this image belongs to: local variant id (admin) or
   *  EcoMate external variant id (bridge). Null = not variant-specific. */
  variantId: string | null;
}

export interface ImageSelection {
  /** Local id of the exact selected variant, when fully resolved. */
  variantId?: string | null;
  /** EcoMate external id of the selected variant, when synced. */
  variantExternalId?: string | null;
  colour?: string | null;
}

export interface VariantColourRef {
  id: string;
  externalId?: string | null;
  colour: string | null;
}

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** Lower = earlier in the gallery. */
export function imageRank(
  image: ProductImageMeta,
  selection: ImageSelection,
  variants: VariantColourRef[] = [],
): number {
  const selColour = norm(selection.colour);
  const linkedVariant = image.variantId
    ? variants.find(
        (v) => v.id === image.variantId || (v.externalId && v.externalId === image.variantId),
      )
    : undefined;
  const imgColour = norm(image.colour) || norm(linkedVariant?.colour);
  const exact =
    Boolean(image.variantId) &&
    (image.variantId === selection.variantId ||
      (Boolean(selection.variantExternalId) && image.variantId === selection.variantExternalId));
  if (exact) return 0;
  if (selColour && imgColour === selColour) {
    // Colour-only image beats another size's image of the same colour;
    // before a size is chosen both are equally "this colour", so a
    // variant-linked image only drops behind when an exact variant is
    // already resolved (and this is not it).
    return image.variantId && selection.variantId ? 2 : 1;
  }
  if (!imgColour && !image.variantId) return 3; // shared
  if (!selColour && !selection.variantId) return 3; // nothing selected: keep order
  return 4; // another colour / variant
}

/**
 * Gallery order for a selection. Stable within each rank (merchant
 * sort_order preserved), duplicate URLs collapsed keeping the best-ranked
 * copy so the same photo never shows twice.
 */
export function orderVariantImages(
  images: ProductImageMeta[],
  selection: ImageSelection,
  variants: VariantColourRef[] = [],
): ProductImageMeta[] {
  const ranked = images
    .map((image, index) => ({ image, index, rank: imageRank(image, selection, variants) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index);
  const seen = new Set<string>();
  const out: ProductImageMeta[] = [];
  for (const { image } of ranked) {
    if (seen.has(image.url)) continue;
    seen.add(image.url);
    out.push(image);
  }
  return out;
}

/** First image that represents a colour (for colour swatch thumbnails). */
export function colourImage(
  images: ProductImageMeta[],
  colour: string,
  variants: VariantColourRef[] = [],
): ProductImageMeta | null {
  const ordered = orderVariantImages(images, { colour }, variants);
  return ordered.find((i) => imageRank(i, { colour }, variants) <= 1) ?? null;
}

/* ---------- Admin assignment encoding ----------
 * One <select> per image: "" = shared, "colour:<name>", "variant:<id>".
 * Colour names may contain ":" — only the prefix is parsed. */
export type ImageAssignment =
  { kind: "shared" } | { kind: "colour"; colour: string } | { kind: "variant"; variantId: string };

export function parseImageAssignment(raw: string | null | undefined): ImageAssignment {
  const v = String(raw ?? "");
  if (v.startsWith("colour:") && v.slice(7).trim())
    return { kind: "colour", colour: v.slice(7).trim() };
  if (v.startsWith("variant:") && v.slice(8).trim())
    return { kind: "variant", variantId: v.slice(8).trim() };
  return { kind: "shared" };
}

export function imageAssignmentValue(
  image: Pick<ProductImageMeta, "colour" | "variantId">,
): string {
  if (image.variantId) return `variant:${image.variantId}`;
  if (image.colour) return `colour:${image.colour}`;
  return "";
}

/**
 * Main-gallery set for a selected colour (Boss 2026-12-11 refinement):
 * only that colour's images slide in the main gallery, so the count
 * reads e.g. 1/3 for three red photos. Exact-variant and colour-generic
 * images win; another size's photos of the same colour are used only
 * when nothing closer exists. No linked images at all = shared images,
 * and no shared either = the full gallery (never an empty PDP).
 */
export function variantGalleryImages(
  images: ProductImageMeta[],
  selection: ImageSelection & { colour: string },
  variants: VariantColourRef[] = [],
): ProductImageMeta[] {
  const ordered = orderVariantImages(images, selection, variants);
  const rankOf = (i: ProductImageMeta) => imageRank(i, selection, variants);
  const close = ordered.filter((i) => rankOf(i) <= 1);
  if (close.length) return close;
  const sameColour = ordered.filter((i) => rankOf(i) === 2);
  if (sameColour.length) return sameColour;
  const shared = ordered.filter((i) => rankOf(i) === 3);
  return shared.length ? shared : ordered;
}

export interface ColourThumb {
  colour: string;
  /** Representative (first) image of the colour, null when unlinked. */
  image: ProductImageMeta | null;
  /** How many images selecting this colour puts in the main gallery. */
  count: number;
}

/** One thumbnail per colour variant, in the colours' display order. */
export function colourThumbs(
  images: ProductImageMeta[],
  colours: string[],
  variants: VariantColourRef[] = [],
): ColourThumb[] {
  return colours.map((colour) => ({
    colour,
    image: colourImage(images, colour, variants),
    count: variantGalleryImages(images, { colour }, variants).length,
  }));
}
