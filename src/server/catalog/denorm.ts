import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";

type Exec = { execute: (q: ReturnType<typeof sql>) => Promise<unknown> };

/** Recompute product denorm (price/compare-at from in-stock variants first,
 *  in_stock, search_text incl. brand/category/tags) in the caller's tx. */
export async function refreshProductDenorm(productId: string, exec: Exec = getDb()): Promise<void> {
  await exec.execute(sql`UPDATE products p
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN categories c ON c.id = p.category_id
    SET p.price = COALESCE(
          (SELECT MIN(price) FROM variants WHERE product_id = p.id AND stock_status = 'in_stock'),
          (SELECT MIN(price) FROM variants WHERE product_id = p.id), p.price),
        p.compare_at_price = (
          SELECT compare_at_price FROM variants
          WHERE product_id = p.id AND stock_status = 'in_stock'
          ORDER BY price ASC LIMIT 1),
        p.in_stock = EXISTS(SELECT 1 FROM variants WHERE product_id = p.id AND stock_status = 'in_stock'),
        p.search_text = CONCAT_WS(' ', p.name, p.sku, b.name, c.name,
          (SELECT GROUP_CONCAT(t.name SEPARATOR ' ') FROM product_tags pt
             JOIN tags t ON t.id = pt.tag_id WHERE pt.product_id = p.id))
    WHERE p.id = ${productId}`);
}

/** Refresh search_text for every product (taxonomy rename). */
export async function refreshAllSearchText(exec: Exec = getDb()): Promise<void> {
  await exec.execute(sql`UPDATE products p
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN categories c ON c.id = p.category_id
    SET p.search_text = CONCAT_WS(' ', p.name, p.sku, b.name, c.name,
      (SELECT GROUP_CONCAT(t.name SEPARATOR ' ') FROM product_tags pt
         JOIN tags t ON t.id = pt.tag_id WHERE pt.product_id = p.id))`);
}
