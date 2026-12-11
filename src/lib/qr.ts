/**
 * Minimal local QR encoder (byte mode, error-correction level M, versions
 * 1–10) so 2FA enrolment can show a scannable code without any external
 * service or extra dependency. Returns a module matrix (true = dark), or
 * null when the text is too long — callers then fall back to showing the
 * secret for manual entry.
 */

// ECC level M tables, versions 1..10.
const ECC_PER_BLOCK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const NUM_BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const ALIGNMENT: number[][] = [
  [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
  [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
];

function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const numAlign = Math.floor(version / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}
const totalCodewords = (v: number) => Math.floor(rawDataModules(v) / 8);
const dataCodewords = (v: number) => totalCodewords(v) - ECC_PER_BLOCK[v - 1]! * NUM_BLOCKS[v - 1]!;

/** Byte capacity at level M for the largest supported version (10). */
export function qrCapacityBytes(): number {
  // 4 mode bits + 16 count bits at version 10.
  return Math.floor((dataCodewords(10) * 8 - 20) / 8);
}

/* GF(256) arithmetic with primitive polynomial 0x11D. */
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x; GF_LOG[x] = i;
    x <<= 1; if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]!;
}
const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!);

function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMul(result[j]!, root);
      if (j + 1 < result.length) result[j]! ^= result[j + 1]!;
    }
    root = gfMul(root, 0x02);
  }
  return result;
}
function rsRemainder(data: number[], divisor: number[]): number[] {
  const result = new Array<number>(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ result.shift()!;
    result.push(0);
    divisor.forEach((coef, i) => { result[i]! ^= gfMul(coef, factor); });
  }
  return result;
}

function dataCodewordsFor(bytes: Uint8Array, version: number): number[] {
  const capacityBits = dataCodewords(version) * 8;
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4); // byte mode
  push(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  push(0, Math.min(4, capacityBits - bits.length)); // terminator
  push(0, (8 - (bits.length % 8)) % 8); // byte align
  for (let pad = 0xec; bits.length < capacityBits; pad ^= 0xec ^ 0x11) push(pad, 8);
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    out.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0));
  }
  return out;
}

function addEccAndInterleave(data: number[], version: number): number[] {
  const numBlocks = NUM_BLOCKS[version - 1]!;
  const eccLen = ECC_PER_BLOCK[version - 1]!;
  const total = totalCodewords(version);
  const shortBlockLen = Math.floor(total / numBlocks);
  const numShort = numBlocks - (total % numBlocks);
  const divisor = rsDivisor(eccLen);
  const blocks: number[][] = [];
  let k = 0;
  for (let i = 0; i < numBlocks; i++) {
    const datLen = shortBlockLen - eccLen + (i >= numShort ? 1 : 0);
    const block = data.slice(k, k + datLen);
    k += datLen;
    const full = [...block, ...rsRemainder(block, divisor)];
    // Short blocks get a pad byte after their data so every block has the
    // same length; the pad is skipped during interleaving (never emitted).
    if (i < numShort) full.splice(datLen, 0, -1);
    blocks.push(full);
  }
  const out: number[] = [];
  const maxLen = Math.max(...blocks.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const block of blocks) {
      const v = block[i];
      if (v !== undefined && v !== -1) out.push(v);
    }
  }
  return out;
}

/** Format information bits for ECC level M (format indicator 00) + mask. */
export function qrFormatBits(mask: number): number {
  const data = mask; // (0b00 << 3) | mask
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}
/** Version information bits (versions >= 7). */
export function qrVersionBits(version: number): number {
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | rem;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function buildMatrix(version: number, codewords: number[], mask: number): boolean[][] {
  const size = version * 4 + 17;
  const modules: (boolean | null)[][] = Array.from({ length: size }, () => new Array<boolean | null>(size).fill(null));
  const set = (x: number, y: number, v: boolean) => {
    if (x >= 0 && x < size && y >= 0 && y < size) modules[y]![x] = v;
  };
  // Timing patterns.
  for (let i = 0; i < size; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
  // Finder patterns with separators.
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      set(cx + dx, cy + dy, dist !== 2 && dist !== 4);
    }
  }
  // Alignment patterns.
  const centers = ALIGNMENT[version - 1]!;
  centers.forEach((cy, iy) => centers.forEach((cx, ix) => {
    const corner = (ix === 0 && iy === 0) || (ix === 0 && iy === centers.length - 1) || (ix === centers.length - 1 && iy === 0);
    if (corner) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }));
  // Reserve format information (drawn for real below) + dark module.
  const drawFormat = (m: number) => {
    const bits = qrFormatBits(m);
    const bit = (i: number) => ((bits >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  drawFormat(0);
  // Version information.
  if (version >= 7) {
    const bits = qrVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const v = ((bits >>> i) & 1) !== 0;
      set(size - 11 + (i % 3), Math.floor(i / 3), v);
      set(Math.floor(i / 3), size - 11 + (i % 3), v);
    }
  }
  // Data placement: upward zigzag from bottom-right, skipping column 6.
  const totalBits = codewords.length * 8;
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (modules[y]![x] === null) {
          let v = i < totalBits && ((codewords[i >>> 3]! >>> (7 - (i & 7))) & 1) !== 0;
          if (MASKS[mask]!(x, y)) v = !v;
          modules[y]![x] = v;
          i++;
        }
      }
    }
  }
  drawFormat(mask);
  return modules.map((row) => row.map((v) => v ?? false));
}

function penaltyScore(m: boolean[][]): number {
  const size = m.length;
  let score = 0;
  const lines: boolean[][] = [...m, ...m[0]!.map((_, x) => m.map((row) => row[x]!))];
  for (const line of lines) {
    // Rule 1: runs of >= 5 same-colour modules.
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) run++;
      else { if (run >= 5) score += 3 + (run - 5); run = 1; }
    }
    // Rule 3: finder-like pattern with 4-module light guard.
    const s = line.map((v) => (v ? "1" : "0")).join("");
    for (const pattern of ["00001011101", "10111010000"]) {
      let idx = s.indexOf(pattern);
      while (idx !== -1) { score += 40; idx = s.indexOf(pattern, idx + 1); }
    }
  }
  // Rule 2: 2x2 same-colour blocks.
  for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
    const v = m[y]![x];
    if (v === m[y]![x + 1] && v === m[y + 1]![x] && v === m[y + 1]![x + 1]) score += 3;
  }
  // Rule 4: dark-module proportion.
  const dark = m.flat().filter(Boolean).length;
  const total = size * size;
  const k = Math.max(0, Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1);
  score += k * 10;
  return score;
}

/** Encode text as a QR module matrix (ECC M), or null if it does not fit. */
export function encodeQr(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text);
  for (let version = 1; version <= 10; version++) {
    const countBits = version < 10 ? 8 : 16;
    if (4 + countBits + bytes.length * 8 > dataCodewords(version) * 8) continue;
    const codewords = addEccAndInterleave(dataCodewordsFor(bytes, version), version);
    let best: boolean[][] | null = null;
    let bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const matrix = buildMatrix(version, codewords, mask);
      const score = penaltyScore(matrix);
      if (score < bestScore) { bestScore = score; best = matrix; }
    }
    return best;
  }
  return null;
}
