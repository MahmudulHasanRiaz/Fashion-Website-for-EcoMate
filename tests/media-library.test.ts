import { describe, expect, it } from "vitest";
import {
  canDeleteAsset, dedupeUrls, driverFromUrl, escapeLike, formatBytes,
  formatDimensions, sanitizeAlt, storageKeyFromUrl, usageSummary,
  validateImageMeta,
} from "@/server/media/logic";
import { detectImageType } from "@/server/storage";

describe("media upload validation", () => {
  it("accepts allowed raster types within caps", () => {
    expect(validateImageMeta({ mime: "image/jpeg", sizeBytes: 1000, width: 800, height: 1000 })).toBeNull();
    expect(validateImageMeta({ mime: "image/avif", sizeBytes: 1000, width: 800, height: 1000 })).toBeNull();
    // Unverifiable dimensions are rejected for every type, AVIF included.
    expect(validateImageMeta({ mime: "image/avif", sizeBytes: 1000 })).toMatch(/could not be verified/);
    expect(validateImageMeta({ mime: "image/png", sizeBytes: 1000 })).toMatch(/could not be verified/);
  });
  it("rejects SVG and unknown types", () => {
    expect(validateImageMeta({ mime: "image/svg+xml", sizeBytes: 1000 })).toMatch(/no SVG/);
    expect(validateImageMeta({ mime: null, sizeBytes: 1000 })).toMatch(/Only JPG/);
    // Magic-byte layer: an SVG document is never detected as an image.
    expect(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
  });
  it("rejects oversize files and decode-bomb dimensions", () => {
    expect(validateImageMeta({ mime: "image/png", sizeBytes: 6 * 1024 * 1024 })).toMatch(/5 MB/);
    expect(validateImageMeta({ mime: "image/png", sizeBytes: 0 })).toMatch(/empty/);
    expect(validateImageMeta({ mime: "image/png", sizeBytes: 10, width: 9000, height: 10 })).toMatch(/8000px/);
    expect(validateImageMeta({ mime: "image/png", sizeBytes: 10, width: 8000, height: 8000 })).toMatch(/8000px/);
    expect(validateImageMeta({ mime: "image/png", sizeBytes: 10, width: 0, height: 10 })).toMatch(/invalid/);
  });
});

describe("storage key / driver derivation", () => {
  it("derives keys for local and R2 upload URLs only", () => {
    expect(storageKeyFromUrl("/uploads/abc-123.jpg")).toBe("uploads/abc-123.jpg");
    expect(storageKeyFromUrl("https://cdn.example.com/uploads/abc.webp")).toBe("uploads/abc.webp");
    expect(storageKeyFromUrl("https://example.com/images/abc.jpg")).toBeNull();
    expect(storageKeyFromUrl("/uploads/../secret.jpg")).toBeNull();
    expect(storageKeyFromUrl("/demo/hero.jpg")).toBeNull();
  });
  it("classifies drivers", () => {
    expect(driverFromUrl("/uploads/a.png")).toBe("local");
    expect(driverFromUrl("https://cdn.example.com/uploads/a.png")).toBe("r2");
    expect(driverFromUrl("https://example.com/a.png")).toBe("external");
  });
});

describe("usage / orphan-cleanup decision", () => {
  it("never deletes a referenced file", () => {
    expect(canDeleteAsset({ refs: [], total: 0 })).toBe(true);
    expect(canDeleteAsset({ refs: [{ kind: "Product image", label: "Panjabi" }], total: 1 })).toBe(false);
    expect(canDeleteAsset({ refs: [], total: 3 })).toBe(false);
  });
  it("summarises usage for the warning UI", () => {
    expect(usageSummary({ refs: [], total: 0 })).toBe("Not used anywhere");
    expect(usageSummary({
      refs: [{ kind: "Product image", label: "A" }, { kind: "Settings", label: "Logo / favicon" }],
      total: 2,
    })).toBe("Used in 2 places (Product image, Settings)");
  });
  it("escapes LIKE wildcards in URLs", () => {
    expect(escapeLike("/uploads/a_b%c.jpg")).toBe("/uploads/a\\_b\\%c.jpg");
  });
});

describe("display + form helpers", () => {
  it("formats bytes and dimensions", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3.0 MB");
    expect(formatBytes(null)).toBe("—");
    expect(formatDimensions(1200, 1600)).toBe("1200×1600");
    expect(formatDimensions(null, 1600)).toBe("—");
  });
  it("sanitises alt text", () => {
    expect(sanitizeAlt("  Red panjabi  ")).toBe("Red panjabi");
    expect(sanitizeAlt("   ")).toBeNull();
    expect(sanitizeAlt(42)).toBeNull();
    expect(sanitizeAlt("x".repeat(300))).toHaveLength(255);
  });
  it("dedupes picked URLs and skips already-attached", () => {
    expect(dedupeUrls(["/uploads/a.jpg", " /uploads/a.jpg ", "/uploads/b.jpg", ""]))
      .toEqual(["/uploads/a.jpg", "/uploads/b.jpg"]);
    expect(dedupeUrls(["/uploads/a.jpg"], ["/uploads/a.jpg"])).toEqual([]);
  });
});
