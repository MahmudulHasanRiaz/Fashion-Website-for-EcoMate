"use client";
import { useRef, useState } from "react";
import { Check, Copy, Upload } from "lucide-react";
import { uploadMedia } from "@/server/media/actions";
import { btnCls, btnCompactCls, fileInputCls } from "./ui";

export function CopyUrlButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className={btnCompactCls("outline")}
      onClick={async () => {
        try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600); }
        catch { /* clipboard unavailable — URL is visible on the card */ }
      }}>
      {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      {copied ? "Copied" : "Copy URL"}
    </button>
  );
}

/** Multi-upload with previews; submits to the uploadMedia server action. */
export function MediaUploader() {
  const [previews, setPreviews] = useState<string[]>([]);
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <form action={uploadMedia} encType="multipart/form-data" className="grid gap-2">
      <input ref={ref} name="files" type="file" multiple
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        className={fileInputCls} aria-label="Images to upload"
        onChange={(e) => {
          previews.forEach((u) => URL.revokeObjectURL(u));
          const files = [...(e.target.files ?? [])].slice(0, 10);
          setCount(files.length);
          setPreviews(files.map((f) => URL.createObjectURL(f)));
        }} />
      {previews.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {previews.map((src, i) => (
            <li key={i}>              <img src={src} alt="" className="h-14 w-14 rounded-md border border-border object-cover" /></li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={btnCls} disabled={count === 0}>
          <Upload size={16} aria-hidden />Upload{count ? ` ${count} image${count === 1 ? "" : "s"}` : ""}
        </button>
        <span className="text-xs text-muted-foreground tabular-nums">
          JPG, PNG, WebP, GIF or AVIF · max 5 MB each · up to 10 at once. No SVG.
        </span>
      </div>
    </form>
  );
}
