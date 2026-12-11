/**
 * Regenerates the bundled demo placeholder imagery in public/demo/.
 * Clean abstract fashion placeholders (soft gradient, arch + disc motif) —
 * deliberately NO product-name text: the old gradient+giant-text SVGs read
 * as broken imagery and clashed with hero headlines when used as hero art.
 * Run: node scripts/generate-demo-images.mjs
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(process.cwd(), "public", "demo");

function placeholder(hue, variant) {
  const flip = variant % 2 === 1;
  const archX = flip ? 330 : 120;
  const discX = flip ? 150 : 450;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},42%,86%)"/><stop offset="1" stop-color="hsl(${hue},38%,68%)"/></linearGradient></defs><rect width="600" height="800" fill="url(#g)"/><circle cx="${discX}" cy="210" r="120" fill="hsl(${hue},45%,92%)" opacity="0.55"/><path d="M${archX} 800 L${archX} 340 A150 150 0 0 1 ${archX + 300} 340 L${archX + 300} 800 Z" fill="hsl(${hue},40%,58%)" opacity="0.45"/><path d="M${archX + 45} 800 L${archX + 45} 380 A105 105 0 0 1 ${archX + 255} 380 L${archX + 255} 800 Z" fill="hsl(${hue},44%,76%)" opacity="0.65"/><rect y="712" width="600" height="88" fill="hsl(${hue},36%,52%)" opacity="0.35"/></svg>\n`;
}

let count = 0;
for (const file of readdirSync(dir).filter((f) => f.endsWith(".svg")).sort()) {
  const path = join(dir, file);
  const current = readFileSync(path, "utf8");
  const hue = Number(current.match(/hsl\((\d+)/)?.[1] ?? 210);
  const variant = Number(file.match(/-(\d+)\.svg$/)?.[1] ?? 1);
  writeFileSync(path, placeholder(hue, variant));
  count += 1;
}
console.log(`Regenerated ${count} demo placeholder images (no text).`);
