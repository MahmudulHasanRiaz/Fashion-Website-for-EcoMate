/** Elegant no-photo placeholder: deterministic soft gradient + woven
 *  diamond pattern + product initials. Never a fake photo, never the
 *  full product name in giant text. Server/client safe (pure). */
const HUES = [350, 24, 42, 96, 152, 196, 232, 272, 318];
function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
export function productInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "·";
  return words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}
export function ProductPlaceholder({ name, className = "" }: { name: string; className?: string }) {
  const hue = HUES[hash(name) % HUES.length]!;
  return (
    <span aria-hidden className={`relative grid h-full w-full place-items-center overflow-hidden ${className}`}
      style={{
        background:
          `radial-gradient(120% 90% at 82% 8%, hsl(${hue} 55% 88%) 0%, transparent 55%),` +
          `linear-gradient(150deg, hsl(${hue} 42% 90%), hsl(${hue} 38% 72%))`,
      }}>
      <span className="absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage:
            `repeating-linear-gradient(45deg, hsl(${hue} 45% 32%) 0 1px, transparent 1px 14px),` +
            `repeating-linear-gradient(-45deg, hsl(${hue} 45% 32%) 0 1px, transparent 1px 14px)`,
        }} />
      <span className="absolute -bottom-1/4 left-1/2 aspect-square w-[85%] -translate-x-1/2 rounded-t-full"
        style={{ background: `hsl(${hue} 40% 58% / 0.28)` }} />
      <span className="relative grid aspect-square w-[38%] max-w-20 place-items-center rounded-full border border-white/60 bg-white/35 font-serif text-[clamp(0.9rem,4vw,1.6rem)] font-semibold tracking-[0.08em] backdrop-blur-[2px]"
        style={{ color: `hsl(${hue} 42% 30%)` }}>
        {productInitials(name)}
      </span>
    </span>
  );
}
