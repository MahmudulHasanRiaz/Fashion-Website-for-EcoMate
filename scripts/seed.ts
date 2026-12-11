/**
 * Demo seed CLI — thin wrapper over the shared server module
 * (src/server/demo/seed-demo.ts), also used by the setup wizard and admin.
 * Run: DATABASE_URL=<redacted>
 */
async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL required");
    process.exit(1);
  }
  const { seedDemoData } = await import("../src/server/demo/seed-demo");
  const result = await seedDemoData();
  console.log(
    result.status === "already-present"
      ? "Demo data already present, skipping."
      : `Seeded ${result.insertedProducts} demo products (${result.skippedProducts} already present), categories, brands, tags, coupon WELCOME10, manual gateways, delivery zones, CMS pages, content blocks.`,
  );
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
