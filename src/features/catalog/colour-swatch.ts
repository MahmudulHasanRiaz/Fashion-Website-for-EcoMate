/** Colour-name → swatch hex for PDP colour selectors. Unknown names return
 *  null and the UI shows the initial letter instead of a wrong colour. */
const SWATCHES: Record<string, string> = {
  black: "#171717", white: "#ffffff", offwhite: "#faf7f0", ivory: "#fffff0",
  cream: "#fffdd0", beige: "#e8dcc3", brown: "#7c4a2d", chocolate: "#4b2e2b",
  tan: "#d2b48c", khaki: "#b8a888", olive: "#6b7c3f", green: "#1e7d46",
  emerald: "#0f7a5c", teal: "#0f766e", mint: "#a7e8c9", sage: "#9caf88",
  blue: "#2563eb", navy: "#1e2a5a", sky: "#7dd3fc", "sky blue": "#7dd3fc",
  denim: "#3b5b8c", turquoise: "#2bb3a3", purple: "#7c3aed", lavender: "#c4b5fd",
  violet: "#8b5cf6", pink: "#f472b6", "hot pink": "#ec4899", magenta: "#d946ef",
  red: "#dc2626", maroon: "#7f1d2d", burgundy: "#800020", wine: "#722f37",
  orange: "#f97316", coral: "#ff7f50", peach: "#ffdab9", yellow: "#facc15",
  mustard: "#d4a017", gold: "#c9a227", golden: "#daa520", silver: "#c0c0c0",
  grey: "#8a8a8a", gray: "#8a8a8a", charcoal: "#36454f", ash: "#b2beb5",
  multi: "#e11d48", multicolour: "#e11d48", multicolor: "#e11d48",
  "light blue": "#7dd3fc", "dark blue": "#1e3a8a", "light green": "#86efac",
  "dark green": "#14532d", "light pink": "#fbcfe8", "dark red": "#991b1b",
  "light grey": "#d4d4d8", "light gray": "#d4d4d8", "dark grey": "#52525b",
  "dark gray": "#52525b", "baby pink": "#f9a8d4", "royal blue": "#1d4ed8",
  "bottle green": "#064e3b", "off white": "#faf7f0",
};
export function swatchColour(name: string): string | null {
  const key = name.trim().toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
  if (SWATCHES[key]) return SWATCHES[key];
  // "Light Blue" / "Dark Green" style names resolve on their base colour.
  const words = key.split(" ");
  for (let i = words.length - 1; i >= 0; i--) {
    const base = SWATCHES[words[i]!];
    if (base) return base;
  }
  return null;
}
/** Multi-colour swatches get a rainbow gradient instead of a flat fill. */
export function isMultiColour(name: string): boolean {
  return /^multi/i.test(name.trim());
}
