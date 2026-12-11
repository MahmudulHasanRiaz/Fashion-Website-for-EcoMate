import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { LEGAL_PAGES } from "@/features/content/legal-pages";

/**
 * Seed default legal pages as admin-editable CMS pages. Insert-only:
 * existing slugs (admin-edited or demo) are never touched, so re-running is
 * always safe. is_demo=0 — removing demo data must not delete legal pages.
 */
export async function seedLegalPages(): Promise<number> {
  if (!isDbConfigured()) return 0;
  const db = getDb();
  const now = new Date();
  let inserted = 0;
  for (const page of LEGAL_PAGES) {
    const [result] = await db.execute(sql`
      INSERT IGNORE INTO cms_pages (id,title,slug,body,status,is_demo,created_at,updated_at)
      VALUES (${randomUUID()},${page.title},${page.slug},${page.body},'published',0,${now},${now})`);
    inserted += Number((result as { affectedRows?: number }).affectedRows ?? 0);
  }
  return inserted;
}

let ensured: Promise<void> | null = null;
/** Once per process (success cached, failure retried next request) so
 *  existing deployments get legal pages without a terminal or re-setup. */
export function ensureLegalPages(): Promise<void> {
  if (!isDbConfigured()) return Promise.resolve();
  ensured ??= seedLegalPages().then(
    () => undefined,
    (err) => {
      ensured = null;
      console.error("Legal page seed failed:", err instanceof Error ? err.message : "unknown error");
    },
  );
  return ensured;
}
