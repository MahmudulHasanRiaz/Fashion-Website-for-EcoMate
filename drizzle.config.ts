import { defineConfig } from "drizzle-kit";
export default defineConfig({ dialect:"mysql", schema:"./src/server/db/schema.ts", out:"./src/server/db/migrations", dbCredentials:{ url: process.env.DATABASE_URL ?? "mysql://root:root@localhost:3306/fashion_store" } });
