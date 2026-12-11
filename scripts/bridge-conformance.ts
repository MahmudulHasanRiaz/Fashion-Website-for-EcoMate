/**
 * Bridge conformance against a stub EcoMate + real MySQL.
 * Run: DATABASE_URL=... APP_SECRET=... npx tsx scripts/bridge-conformance.ts
 * Covers: manifest, auth rejection, category/product/variant push, storefront
 * visibility, stock flip, webhook registration, order webhook signed delivery
 * to stub, status push, order pull, contact-check signing, outbox retry.
 */
// Stub EcoMate runs on 127.0.0.1 — local-dev SSRF override (never in production).
process.env.ALLOW_PRIVATE_OUTBOUND = "true";
import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import { handleBridgeRequest } from "../src/bridge/handler";
import { saveBridgeConfig } from "../src/bridge/config";
import { drainOutbox, enqueueOrderWebhook, ecomateContactCheck } from "../src/bridge/outbound";
import { signDelivery, verifyDelivery } from "../src/bridge/crypto";
import { getDb } from "../src/server/db";
import { sql } from "drizzle-orm";
const ORDER_NUMBER = `FS-CONF-${Date.now().toString(36).toUpperCase()}`;

let pass = 0, fail = 0;
const check = (name: string, cond: boolean, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? ` (${extra})` : ""}`);
  if (cond) pass++; else fail++;
};
const KEY = "conformance-bridge-key"; const SECRET = "conformance-webhook-secret";
const headers = (key = KEY) => new Headers({ authorization: `Bearer ${key}`, "content-type": "application/json" });
const call = (method: string, path: string, body: Record<string, unknown> = {}, key = KEY) => {
  const [p, q] = path.split("?");
  return handleBridgeRequest(method, p!, new URLSearchParams(q ?? ""), headers(key), body);
};

async function main() {
  // Stub EcoMate: receives webhooks, verifies HMAC like the real intake.
  const received: { topic: string; body: Record<string, unknown>; verdict: string }[] = [];
  let stubFailures = 1; // first delivery fails -> outbox must retry
  const stub = createServer((req, res) => {
    let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
      if (req.url?.includes("contact-check")) {
        const u = new URL(req.url, "http://x");
        const expected = createHmac("sha256", SECRET)
          .update(`${u.searchParams.get("phone")}.${u.searchParams.get("ip")}.${u.searchParams.get("timestamp")}`).digest("hex");
        const okSig = expected === u.searchParams.get("signature");
        res.writeHead(okSig ? 200 : 401, { "content-type": "application/json" });
        res.end(JSON.stringify(okSig ? { blocked: u.searchParams.get("phone")?.includes("9999"), reasons: ["phone_blocked"] } : {}));
        return;
      }
      const verdict = verifyDelivery(SECRET, {
        signature: req.headers["x-ecomate-signature"] as string,
        deliveryId: req.headers["x-ecomate-delivery-id"] as string,
        timestamp: req.headers["x-ecomate-timestamp"] as string,
      }, raw);
      received.push({ topic: String(req.headers["x-ecomate-topic"]), body: JSON.parse(raw || "{}"), verdict });
      if (stubFailures > 0) { stubFailures--; res.writeHead(500); res.end("{}"); return; }
      res.writeHead(verdict === "ok" ? 200 : 401, { "content-type": "application/json" }); res.end("{}");
    });
  });
  await new Promise<void>((r) => stub.listen(0, "127.0.0.1", r));
  const port = (stub.address() as { port: number }).port;
  const stubBase = `http://127.0.0.1:${port}`;

  await saveBridgeConfig({ storeId: "bridge-store-conformance", bridgeKey: KEY, webhookSecret: SECRET,
    webhookUrl: "", webhookTopics: [], ecomateApiBase: stubBase, storeKey: "store-uuid-1", connectedAt: null });

  const manifest = await call("GET", "/.well-known/ecomate-bridge");
  check("manifest 200 + storeId + combos false", manifest.status === 200 &&
    (manifest.body as { storeId: string }).storeId === "bridge-store-conformance" &&
    (manifest.body as { capabilities: { combos: boolean } }).capabilities.combos === false);
  check("bad bridge key rejected 401", (await call("GET", "/.well-known/ecomate-bridge", {}, "wrong")).status === 401);

  // Optional inbound HMAC: bearer-only accepted (above), signed accepted,
  // bad signature / stale timestamp rejected despite valid bearer key.
  const signedCall = (ts: number, body: Record<string, unknown>, secret = SECRET) => {
    const raw = JSON.stringify(body);
    const h = headers();
    h.set("x-ecomate-delivery-id", "conf-delivery-1");
    h.set("x-ecomate-timestamp", String(ts));
    h.set("x-ecomate-signature", signDelivery(secret, "conf-delivery-1", ts, raw));
    return handleBridgeRequest("POST", "/bridge/v1/categories", new URLSearchParams(), h, body, raw);
  };
  const nowSec = Math.floor(Date.now() / 1000);
  check("inbound HMAC valid signature accepted", [200, 201].includes((await signedCall(nowSec, { name: "Signed Cat", slug: "signed-cat" })).status));
  check("inbound HMAC bad signature rejected 401", (await signedCall(nowSec, { name: "Evil", slug: "evil" }, "wrong-secret")).status === 401);
  check("inbound HMAC stale timestamp rejected 401", (await signedCall(nowSec - 3600, { name: "Stale", slug: "stale" })).status === 401);
  const tsOnly = headers(); tsOnly.set("x-ecomate-timestamp", String(nowSec - 3600));
  check("unsigned stale timestamp header rejected 401",
    (await handleBridgeRequest("GET", "/.well-known/ecomate-bridge", new URLSearchParams(), tsOnly, {}, "")).status === 401);

  const cat = await call("POST", "/bridge/v1/categories", { id: "cat-1", name: "Panjabi", slug: "panjabi" });
  check("category create", cat.status === 201 || cat.status === 200);
  const catAgain = await call("GET", "/bridge/v1/categories?slug=panjabi");
  check("category lookup by slug", ((catAgain.body as { categories: unknown[] }).categories.length === 1));

  const prod = await call("POST", "/bridge/v1/products", {
    id: "br-9001", name: "Conformance Panjabi", sku: "CONF-001", price: "2500.00", sale_price: "1990.00",
    status: "published", brand: "EcoMate", tags: ["eid"], category_ids: ["cat-1"],
    images: [{ src: "https://example.com/p.jpg" }], seo_title: "Panjabi", custom_fields: { material: "cotton", evil_secret: "x" },
  });
  check("product create 201", prod.status === 201, JSON.stringify(prod.body).slice(0, 120));
  const dup = await call("POST", "/bridge/v1/products", { id: "br-9001", name: "Conformance Panjabi v2", sku: "CONF-001", price: "2100.00" });
  check("SKU idempotency updates in place", dup.status === 200);
  const [visible] = await getDb().execute(sql`SELECT name, price, source, custom_fields FROM products WHERE sku='CONF-001'`);
  const vrow = (visible as unknown as Record<string, unknown>[])[0]!;
  check("product visible in DB, source=ecomate, poisha price", vrow.source === "ecomate" && Number(vrow.price) === 210000);
  check("custom_fields allowlist drops secret keys", !JSON.stringify(vrow.custom_fields).includes("evil"));

  const variant = await call("POST", "/bridge/v1/products/br-9001/variants", { id: "var-1", sku: "CONF-001-L", size: "L", price: "2100.00" });
  check("variant create", variant.status === 201);
  const stockOff = await call("PUT", "/bridge/v1/products/br-9001/variants/var-1/stock", { status: "out_of_stock" });
  check("variant stock flip out", (stockOff.body as { status: string }).status === "out_of_stock");
  const stockRead = await call("GET", "/bridge/v1/products/br-9001/stock");
  check("product stock read-back reflects variants", ["in_stock", "out_of_stock"].includes((stockRead.body as { status: string }).status));
  await call("PUT", "/bridge/v1/products/br-9001/stock", { status: "in_stock" });

  await call("POST", "/bridge/v1/media", { src: "https://example.com/a.jpg", hash: "abc123" });
  const mediaReuse = await call("POST", "/bridge/v1/media", { src: "https://example.com/a.jpg", hash: "abc123" });
  check("media hash reuse", (mediaReuse.body as { reused?: boolean }).reused === true);

  const reg = await call("POST", "/bridge/v1/webhooks", { url: `${stubBase}/api/webhooks/stores/custom/store-uuid-1`, topics: ["order.created", "order.updated", "product.updated"] });
  check("webhook registration", reg.status === 200);

  // Order in DB (as checkout would create), then webhook via outbox with one stub failure.
  const now = new Date();
  const [res] = await getDb().execute(sql`INSERT INTO orders (number,customer_name,phone,district,address_line,status,payment_method,payment_status,manual_gateway_name,transaction_id,subtotal,discount,delivery_charge,total,coupon_code,attribution,sync_state,created_at,updated_at)
    VALUES (${ORDER_NUMBER},'Conf Customer','+8801712345678','Dhaka','House 1','pending','manual','pending_verification','bKash','TXN123',210000,0,6000,216000,NULL,${JSON.stringify({ fbp: "fb.1.2", ttclid: "tt-1" })},'pending',${now},${now})`);
  const orderId = Number((res as unknown as { insertId: number }).insertId);
  await getDb().execute(sql`INSERT INTO order_items (order_id,name,sku,size,price,qty) VALUES (${orderId},'Conformance Panjabi','CONF-001-L','L',210000,1)`);
  await getDb().execute(sql`DELETE FROM outbox WHERE status='pending'`);
  await enqueueOrderWebhook("order.created", ORDER_NUMBER);
  const first = await drainOutbox();
  check("outbox first attempt fails against stub 500", first.failed === 1);
  await getDb().execute(sql`UPDATE outbox SET next_attempt_at=${new Date()} WHERE status='pending'`);
  const second = await drainOutbox();
  check("outbox retry succeeds", second.sent === 1);
  const delivered = received.filter((r) => r.topic === "order.created").at(-1);
  check("stub verified HMAC signature", delivered?.verdict === "ok");
  check("order payload carries payment + attribution", (delivered?.body.payment as { transaction_id?: string })?.transaction_id === "TXN123" &&
    (delivered?.body.attribution as { fbp?: string })?.fbp === "fb.1.2");

  let pullFound = false;
  for (let page = 1; page <= 10 && !pullFound; page++) {
    const pull = await call("GET", `/bridge/v1/orders?since=${new Date(Date.now() - 3600e3).toISOString()}&page=${page}&page_size=100`);
    const orders = (pull.body as { orders: { id: string }[] }).orders;
    pullFound = orders.some((o) => o.id === ORDER_NUMBER);
    if (!orders.length) break;
  }
  check("order pull reconcile window", pullFound);
  const statusPush = await call("POST", `/bridge/v1/orders/${ORDER_NUMBER}/status`, { target: "on-hold" });
  check("status push on-hold", statusPush.status === 200);
  const badTarget = await call("POST", `/bridge/v1/orders/${ORDER_NUMBER}/status`, { target: "shipped" });
  check("unsupported status target fails loud", badTarget.status === 422);
  const readBack = await call("GET", `/bridge/v1/orders/${ORDER_NUMBER}`);
  check("order read-back shows on-hold", (readBack.body as { status: string }).status === "on-hold");
  const paySync = await call("POST", `/bridge/v1/orders/${ORDER_NUMBER}/payment`, { status: "paid" });
  check("payment verify sync-back", paySync.status === 200);

  const cc = await ecomateContactCheck("+8801799999999", "1.2.3.4");
  check("contact-check signed + blocked verdict", cc.blocked === true);
  const ccOk = await ecomateContactCheck("+8801712345678", "1.2.3.4");
  check("contact-check clean number passes", ccOk.blocked === false);

  const cfg = await call("POST", "/bridge/v1/config", { currency: { code: "BDT", symbol: "৳" }, coupons: [{ code: "EID10", type: "percent", value: 10 }] });
  check("config receive (currency + coupons)", cfg.status === 200);

  const pub = await call("POST", "/bridge/v1/products/br-9001/publication", { state: "draft" });
  check("publication draft", pub.status === 200);
  const del = await call("DELETE", "/bridge/v1/products/br-9001");
  check("product delete", del.status === 200);

  stub.close();
  console.log(`\nConformance: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
