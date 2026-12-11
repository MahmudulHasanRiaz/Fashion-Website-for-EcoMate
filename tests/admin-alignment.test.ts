import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";

/**
 * Alignment audit 2026-12-11 (admin remainder): surfaces must use the
 * shared admin recipes instead of hand-rolled variants that drift.
 */
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
// Walk both admin trees with explicit roots (recursive readdir paths are
// relative to each root).
function walk(root: string): string[] {
  return readdirSync(new URL(`../${root}`, import.meta.url), { recursive: true })
    .map(String)
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => `${root}/${f}`);
}
const files = [...walk("src/app/admin"), ...walk("src/components/admin")];

describe("admin alignment recipes", () => {
  it("defines alert/chip/filter/table/empty recipes in admin ui", () => {
    const ui = read("src/components/admin/ui.tsx");
    for (const name of [
      "alertCls", "AdminAlert", "chipCls", "btnCompactCls", "filterBarCls",
      "tableCls", "tdNumCls", "AdminEmptyState", "textareaCls", "selectCls",
      "fileInputCls", "checkboxRowCls", "fieldLabelCls",
    ]) {
      expect(ui, name).toContain(name);
    }
    // Numeric columns: right-aligned + tabular.
    expect(ui).toContain("text-right align-middle tabular-nums");
    // Fixed table layout so columns never shift with content.
    expect(ui).toContain("table-fixed");
  });

  it("no dead class overrides or hand-rolled alerts in admin surfaces", () => {
    for (const f of files) {
      if (f.endsWith("components/admin/ui.tsx")) continue;
      const src = read(f);
      // Appending px-* to a button class loses to px-4 in the stylesheet.
      expect(src, f).not.toMatch(/adminButtonClasses\([^)]*,\s*"px-/);
      expect(src, f).not.toMatch(/btnGhost\}[^"]*px-2/);
      // inputCls w-full defeats an appended w-32.
      expect(src, f).not.toContain("${inputCls} w-");
      // Alerts go through AdminAlert/alertCls, not copied tone classes.
      expect(src, f).not.toMatch(/rounded-md border border-(danger|warning|info|success) bg-\1-surface px-3 py-2/);
      // Label gap is 6px (fieldLabelCls / labelCls), never mb-1/mt-1.
      expect(src, f).not.toContain('className="mb-1 block');
    }
  });

  it("RowEditor edit toggle shares the header row and clamps to two lines", () => {
    const list = read("src/components/admin/list-ui.tsx");
    expect(list).toContain("aria-expanded={open}");
    expect(list).toContain('className="line-clamp-2 break-words text-sm font-semibold"');
    expect(list).toContain("min-w-0 rounded-lg border border-border bg-background");
    expect(list).not.toContain("Close editor");
  });

  it("settings tabs bleed matches main padding and share body edge", () => {
    const settings = read("src/app/admin/(panel)/settings/page.tsx");
    expect(settings).toContain("-mx-3");
    expect(settings).toContain("sm:-mx-4");
    expect(settings).not.toContain('className="-mx-4');
    expect(settings).toContain("chipCls(tab === value)");
  });

  it("sidebar footer scrolls, identity truncates, appearance in More sheet", () => {
    const shell = read("src/components/admin/AdminShell.tsx");
    expect(shell).toContain("h-svh");
    expect(shell).toContain("overflow-y-auto");
    expect(shell).not.toContain("break-all text-xs text-muted-foreground\" title={user.email}");
    expect(shell.match(/ThemeToggle/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("list tables use the table recipe with numeric alignment", () => {
    for (const page of ["orders", "products", "customers"]) {
      const src = read(`src/app/admin/(panel)/${page}/page.tsx`);
      expect(src, page).toContain("tableWrapCls");
      expect(src, page).toContain("<colgroup>");
      expect(src, page).toContain("tdNumCls");
      expect(src, page).toContain("filterBarCls");
      expect(src, page).toContain("AdminEmptyState");
    }
  });
});
