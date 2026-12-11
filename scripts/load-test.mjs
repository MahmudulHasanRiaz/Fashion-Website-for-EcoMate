/**
 * Load test against a running production build (seeded DB).
 * Usage: BASE_URL=http://localhost:3100 CONCURRENCY=20 DURATION_S=30 npm run load-test
 *
 * Mix: home / archive / PDP browsing + COD checkout POSTs.
 * Each virtual user sends a distinct X-Forwarded-For (as behind a proxy)
 * so per-IP rate limits behave as they would for real distinct shoppers.
 * Checkout creates real orders — run only against a demo/staging database.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 20);
const DURATION_S = Number(process.env.DURATION_S ?? 30);

// Discover a product slug from /shop and a variant id from its PDP.
let variantId = process.env.VARIANT_ID ?? null;
let productSlug = process.env.PRODUCT_SLUG ?? null;
if (!productSlug) {
  const shop = await fetch(`${BASE}/shop`).then((r) => r.text()).catch(() => "");
  productSlug = shop.match(/\/product\/([a-z0-9-]+)/)?.[1] ?? null;
}
if (productSlug && !variantId) {
  const pdp = await fetch(`${BASE}/product/${productSlug}`).then((r) => r.text()).catch(() => "");
  variantId = pdp.match(/id\\":\\"([0-9a-f-]{36})\\",\\"sku\\"/)?.[1] ?? null;
}
console.log(`target=${BASE} concurrency=${CONCURRENCY} duration=${DURATION_S}s product=${productSlug ?? "(none found)"} variant=${variantId ? "found" : "none"}`);

const stats = new Map();
function record(kind, ms, status) {
  const s = stats.get(kind) ?? { n: 0, errors: 0, lat: [] };
  s.n += 1;
  if (status >= 400) s.errors += 1;
  s.lat.push(ms);
  stats.set(kind, s);
}

async function timed(kind, fn) {
  const t0 = performance.now();
  try {
    const res = await fn();
    record(kind, performance.now() - t0, res.status);
    await res.arrayBuffer().catch(() => {});
  } catch {
    record(kind, performance.now() - t0, 599);
  }
}

const deadline = Date.now() + DURATION_S * 1000;
let orderSeq = 0;

async function worker(id) {
  const ip = `10.0.${Math.floor(id / 250)}.${(id % 250) + 1}`;
  const headers = { "x-forwarded-for": ip };
  while (Date.now() < deadline) {
    const roll = Math.random();
    if (roll < 0.4) {
      await timed("home", () => fetch(`${BASE}/`, { headers }));
    } else if (roll < 0.7) {
      await timed("archive", () => fetch(`${BASE}/shop`, { headers }));
    } else if (roll < 0.9 && productSlug) {
      await timed("pdp", () => fetch(`${BASE}/product/${productSlug}`, { headers }));
    } else if (variantId) {
      orderSeq += 1;
      const phone = `017${String(10000000 + orderSeq).slice(-8)}`;
      await timed("checkout", () =>
        fetch(`${BASE}/api/checkout`, {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({
            name: "Load Test",
            phone,
            district: "Dhaka",
            addressLine: "Load test address",
            paymentMethod: "cod",
            items: [{ variantId, qty: 1 }],
          }),
        }),
      );
    } else {
      await timed("home", () => fetch(`${BASE}/`, { headers }));
    }
  }
}

const t0 = Date.now();
await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => worker(i)));
const elapsedS = (Date.now() - t0) / 1000;

let total = 0;
for (const [kind, s] of stats) {
  total += s.n;
  const sorted = [...s.lat].sort((a, b) => a - b);
  const p = (q) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]);
  console.log(
    `${kind.padEnd(9)} n=${s.n} errors=${s.errors} p50=${p(0.5)}ms p95=${p(0.95)}ms p99=${p(0.99)}ms`,
  );
}
console.log(`total=${total} req in ${elapsedS.toFixed(1)}s = ${(total / elapsedS).toFixed(1)} req/s`);
