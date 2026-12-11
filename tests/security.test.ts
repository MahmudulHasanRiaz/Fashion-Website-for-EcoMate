import { describe, expect, it } from "vitest";
import { detectImageType } from "@/server/storage";
import { toCsv } from "@/commerce/report";

describe("detectImageType (magic bytes, not client claims)", () => {
  it("accepts real JPEG/PNG/WebP", () => {
    expect(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))?.ext).toBe("jpg");
    expect(
      detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.ext,
    ).toBe("png");
    const webp = Buffer.concat([
      Buffer.from("RIFF"), Buffer.from([0, 0, 0, 0]), Buffer.from("WEBP"),
    ]);
    expect(detectImageType(webp)?.ext).toBe("webp");
  });

  it("rejects HTML/SVG/script payloads", () => {
    expect(detectImageType(Buffer.from("<html><script>alert(1)</script>"))).toBeNull();
    expect(detectImageType(Buffer.from('<svg onload="alert(1)">'))).toBeNull();
    expect(detectImageType(Buffer.from("<?php system($_GET['c']);"))).toBeNull();
  });
});

describe("toCsv formula injection", () => {
  it("neutralises leading = + - @ cells", () => {
    const csv = toCsv([{ name: "=2+5+cmd|' /C calc'!A0", phone: "01712345678" }]);
    expect(csv).toContain(`"'=2+5`);
    expect(csv).not.toContain(`"=2+5`);
  });
});
