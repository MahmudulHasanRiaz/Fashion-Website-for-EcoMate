"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Search, Trash2, Upload, X } from "lucide-react";
import { listMediaForPicker, uploadMediaForPicker } from "@/server/media/actions";
import type { MediaAssetDto } from "@/server/media/service";
import { loadMoreWindow } from "@/lib/admin-list";
import { btnCls, btnCompactCls, btnGhost, inputCls } from "./ui";

const PICKER_STEP = 30;
const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif";

/**
 * Reusable media picker: choose from the library or upload new images.
 * Submits selected URL(s) as hidden input(s) named `name`, so existing
 * server actions that read a URL field work unchanged. Single mode always
 * renders the hidden input (empty = cleared); multi renders one per pick.
 */
export function MediaPicker({ name, label, multiple = false, defaultValue, hint }: {
  name: string; label?: string; multiple?: boolean;
  defaultValue?: string | string[] | null; hint?: string;
}) {
  const initial = (Array.isArray(defaultValue) ? defaultValue : defaultValue ? [defaultValue] : [])
    .filter(Boolean);
  const [selected, setSelected] = useState<string[]>(initial);
  const [open, setOpen] = useState(false);
  const [assets, setAssets] = useState<MediaAssetDto[]>([]);
  const [draft, setDraft] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(PICKER_STEP);
  const fileRef = useRef<HTMLInputElement>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (q: string) => {
    setLoading(true); setShown(PICKER_STEP);
    try { setAssets(await listMediaForPicker(q)); }
    catch { setError("Could not load the media library."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function onSearch(q: string) {
    setSearch(q);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => void load(q), 300);
  }

  function toggle(url: string) {
    setDraft((d) => multiple
      ? (d.includes(url) ? d.filter((u) => u !== url) : [...d, url])
      : (d[0] === url ? [] : [url]));
  }

  async function onUpload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true); setError("");
    const fd = new FormData();
    [...files].slice(0, 10).forEach((f) => fd.append("files", f));
    try {
      const { assets: added, errors } = await uploadMediaForPicker(fd);
      if (errors.length) setError(errors.join(" "));
      if (added.length) {
        setAssets((a) => [...added, ...a.filter((x) => !added.some((n) => n.id === x.id))]);
        setDraft((d) => multiple
          ? [...d, ...added.map((a) => a.url).filter((u) => !d.includes(u))]
          : [added[0]!.url]);
      }
    } catch { setError("Upload failed. Try again."); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  const window_ = loadMoreWindow(shown, assets.length, PICKER_STEP);
  return (
    <div className="grid gap-2">
      {label && <span className="mb-1.5 block text-sm font-medium">{label}</span>}
      {multiple
        ? selected.map((u) => <input key={u} type="hidden" name={name} value={u} />)
        : <input type="hidden" name={name} value={selected[0] ?? ""} />}
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {selected.map((u) => (
            <li key={u} className="group relative">
              <img src={u} alt="" className="h-16 w-16 rounded-md border border-border object-cover" />
              <button type="button" aria-label="Remove image"
                onClick={() => setSelected((s) => s.filter((x) => x !== u))}
                className="absolute -right-2.5 -top-2.5 grid min-h-11 min-w-11 place-items-center rounded-md focus-visible:outline-2 focus-visible:outline-ring">
                <span className="grid h-6 w-6 place-items-center rounded-md border border-border bg-background shadow-sm">
                  <Trash2 size={12} aria-hidden />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnGhost} onClick={() => { setDraft(selected); setSearch(""); setError(""); setOpen(true); void load(""); }}>
          <ImagePlus size={16} aria-hidden />
          {selected.length ? (multiple ? "Add / change images" : "Change image") : multiple ? "Choose images" : "Choose image"}
        </button>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>

      {open && (
        <div className="fixed inset-0 z-(--z-drawer) grid place-items-end p-0 sm:place-items-center sm:p-4"
          role="dialog" aria-modal="true" aria-label="Media library">
          <button type="button" aria-label="Close media library"
            className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="relative flex max-h-[92svh] w-full max-w-3xl flex-col rounded-t-lg border border-border bg-background sm:rounded-lg">
            <div className="flex items-center gap-2 border-b border-border p-3">
              <h2 className="text-base font-bold">Media library</h2>
              <span className="text-xs text-muted-foreground tabular-nums">
                {draft.length} selected{multiple ? "" : " (single)"}
              </span>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)}
                className="ml-auto grid min-h-11 min-w-11 place-items-center rounded-md hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                <X size={18} />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
              <label className="relative min-w-44 flex-1">
                <Search size={16} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input value={search} onChange={(e) => onSearch(e.target.value)}
                  placeholder="Search name or alt text" aria-label="Search media"
                  className={`${inputCls} pl-8`} />
              </label>
              <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden
                onChange={(e) => void onUpload(e.target.files)} />
              <button type="button" className={btnGhost} disabled={uploading}
                onClick={() => fileRef.current?.click()}>
                <Upload size={16} aria-hidden />{uploading ? "Uploading…" : "Upload"}
              </button>
            </div>
            {error && <p role="alert" className="border-b border-border bg-danger-surface px-3 py-2 text-sm font-medium">{error}</p>}
            <div className="min-h-40 flex-1 overflow-y-auto p-3">
              {loading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
                : assets.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No images yet. Upload one to start the library.
                  </p>
                ) : (
                  <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                    {assets.slice(0, window_.visible).map((a) => {
                      const active = draft.includes(a.url);
                      return (
                        <li key={a.id}>
                          <button type="button" onClick={() => toggle(a.url)}
                            aria-pressed={active} title={a.alt || a.originalName || a.url}
                            className={`relative block w-full overflow-hidden rounded-md border text-left focus-visible:outline-2 focus-visible:outline-ring ${active ? "border-accent ring-2 ring-accent/40" : "border-border"}`}>
                                          <img src={a.url} alt={a.alt ?? ""} loading="lazy"
                              className="aspect-square w-full object-cover" />
                            {active && (
                              <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-md bg-accent text-accent-foreground">
                                <Check size={12} />
                              </span>
                            )}
                            <span className="block truncate px-1.5 py-1 text-[11px] text-muted-foreground">
                              {a.alt || a.originalName || "Image"}
                              {a.width && a.height ? ` · ${a.width}×${a.height}` : ""}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              {!loading && assets.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Showing {window_.visible} of {assets.length} images
                    {assets.length >= 120 ? " — search to narrow beyond the first 120 matches" : ""}
                  </span>
                  {window_.hasMore && (
                    <button type="button" className={btnCompactCls("outline")}
                      onClick={() => setShown(window_.next)}>
                      Show more
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border p-3">
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" className={btnCls} disabled={draft.length === 0}
                title={draft.length === 0 ? "Select an image first" : undefined}
                onClick={() => { setSelected(draft); setOpen(false); }}>
                Use selected{draft.length ? ` (${draft.length})` : ""}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
