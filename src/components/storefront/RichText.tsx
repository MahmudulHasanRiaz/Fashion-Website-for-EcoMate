import Link from "next/link";
import { isAdminPath } from "@/lib/admin-link";

/**
 * Safe rich rendering for CMS bodies (admin-editable plain text with a small
 * markdown-lite subset). Everything is parsed
 * into React nodes, and only safe link/image URLs render.
 * Supports: # / ## / ### headings, - bullet lists, 1. numbered lists,
 * > quotes, ![alt](url) images, [text](url) links, **bold**, *italic*,
 * bare URLs (autolinked, wrapped), paragraphs with line breaks.
 */
const SAFE_URL = /^(https?:\/\/|mailto:|tel:|\/(?!\/))/i;
export function isSafeUrl(url: string): boolean {
  return SAFE_URL.test(url.trim());
}

const INLINE = /(!\[[^\]]*\]\([^)\s]+\)|\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*|\*[^*\n]+\*|https?:\/\/[^\s<]+)/g;
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(INLINE).filter((p) => p !== "");
  return parts.map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    const img = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(part);
    if (img) {
      return isSafeUrl(img[2]!)
        ? <img key={key} src={img[2]} alt={img[1]} loading="lazy" decoding="async" className="my-2 max-w-full rounded-lg" />
        : <span key={key}>{img[1]}</span>;
    }
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) {
      // CMS copy must never surface an admin link on the public site
      // (staff reach the panel via the drawer/account options).
      if (!isSafeUrl(link[2]!) || isAdminPath(link[2]!)) return <span key={key}>{link[1]}</span>;
      const cls = "font-medium text-brand underline underline-offset-2 [overflow-wrap:anywhere]";
      return link[2]!.startsWith("/")
        ? <Link key={key} href={link[2]!} className={cls}>{link[1]}</Link>
        : <a key={key} href={link[2]} target="_blank" rel="noopener noreferrer" className={cls}>{link[1]}</a>;
    }
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={key}>{part.slice(1, -1)}</em>;
    if (/^https?:\/\//.test(part)) {
      return <a key={key} href={part} target="_blank" rel="noopener noreferrer"
        className="font-medium text-brand underline underline-offset-2 [overflow-wrap:anywhere]">{part}</a>;
    }
    return <span key={key}>{part}</span>;
  });
}

export function RichText({ body, className = "" }: { body: string; className?: string }) {
  const blocks = body.replace(/\r\n/g, "\n").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className={`grid gap-4 leading-relaxed text-foreground/90 [overflow-wrap:anywhere] ${className}`}>
      {blocks.map((block, bi) => {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        const heading = /^(#{1,3})\s+(.*)$/.exec(lines[0] ?? "");
        if (heading && lines.length === 1) {
          const text = renderInline(heading[2]!, `b${bi}`);
          if (heading[1]!.length === 1) return <h2 key={bi} className="mt-2 text-xl font-bold sm:text-2xl">{text}</h2>;
          if (heading[1]!.length === 2) return <h3 key={bi} className="mt-2 text-lg font-bold">{text}</h3>;
          return <h4 key={bi} className="mt-1 text-base font-bold">{text}</h4>;
        }
        if (lines.every((l) => /^[-*•]\s+/.test(l))) {
          return (
            <ul key={bi} className="list-disc space-y-1.5 pl-5">
              {lines.map((l, li) => <li key={li}>{renderInline(l.replace(/^[-*•]\s+/, ""), `b${bi}-${li}`)}</li>)}
            </ul>
          );
        }
        if (lines.every((l) => /^\d+[.)]\s+/.test(l))) {
          return (
            <ol key={bi} className="list-decimal space-y-1.5 pl-5">
              {lines.map((l, li) => <li key={li}>{renderInline(l.replace(/^\d+[.)]\s+/, ""), `b${bi}-${li}`)}</li>)}
            </ol>
          );
        }
        if (lines.every((l) => l.startsWith(">"))) {
          return (
            <blockquote key={bi} className="border-l-4 border-border-strong pl-4 text-muted-foreground">
              {renderInline(lines.map((l) => l.replace(/^>\s?/, "")).join(" "), `b${bi}`)}
            </blockquote>
          );
        }
        const imgOnly = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(block);
        if (imgOnly && isSafeUrl(imgOnly[2]!)) {
          return <img key={bi} src={imgOnly[2]} alt={imgOnly[1]} loading="lazy" decoding="async" className="max-w-full rounded-lg" />;
        }
        return (
          <p key={bi}>
            {lines.map((line, li) => (
              <span key={li}>{li > 0 ? <br /> : null}{renderInline(line, `b${bi}-${li}`)}</span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
