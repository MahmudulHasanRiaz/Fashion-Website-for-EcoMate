import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Regression guard (homepage + settings crashes): a server component must
 * never import a non-component value (constant/function) from a
 * "use client" module — Next throws at runtime. Shared values belong in
 * src/lib/*. Component imports (PascalCase) and type imports are fine.
 */
const root = join(process.cwd(), "src");
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}
const files = walk(root);
const isClient = (p: string) => readFileSync(p, "utf8").trimStart().startsWith('"use client"');
const clientPaths = new Set(
  files.filter(isClient).map((p) => "@/" + p.slice(root.length + 1).replace(/\.tsx?$/, "")),
);

describe("client/server boundary", () => {
  it("server files import no values from client modules", () => {
    const offenders: string[] = [];
    for (const p of files) {
      if (isClient(p)) continue;
      const src = readFileSync(p, "utf8");
      for (const m of src.matchAll(/import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+"(@\/[^"]+)"/g)) {
        if (!m[2] || !clientPaths.has(m[2])) continue;
        for (const raw of (m[1] ?? "").split(",")) {
          const name = (raw.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0] ?? "");
          if (name && !/^[A-Z]/.test(name) && !raw.trim().startsWith("type ")) {
            offenders.push(`${p.slice(root.length + 1)} imports ${name} from ${m[2]}`);
          } else if (/^[A-Z][A-Z_]+$/.test(name)) {
            offenders.push(`${p.slice(root.length + 1)} imports constant ${name} from ${m[2]}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });
  it("settings tabs + password hint live in shared lib", () => {
    expect(readFileSync(join(root, "lib/settings-tabs.ts"), "utf8").trimStart().startsWith('"use client"')).toBe(false);
    expect(readFileSync(join(root, "lib/password-hint.ts"), "utf8").trimStart().startsWith('"use client"')).toBe(false);
  });
  it("products page has visible actions and no demo control", () => {
    const src = readFileSync(join(root, "app/admin/(panel)/products/page.tsx"), "utf8");
    for (const label of ["Duplicate", "Archive", "New product"]) expect(src).toContain(label);
    expect(src).not.toContain("DemoDataButton");
    expect(src).not.toContain("Remove demo");
  });
  it("account widget is top-corner, not in More sheet", () => {
    const src = readFileSync(join(root, "components/admin/AdminShell.tsx"), "utf8");
    expect(src.indexOf("Account:")).toBeLessThan(src.indexOf('aria-label="More admin sections"'));
    const more = src.slice(src.indexOf('aria-label="More admin sections"'));
    expect(more).not.toContain("Sign out");
    expect(src).toContain("ThemeToggle");
  });
});
