export type BadgeTone = "accent" | "success" | "warning" | "danger" | "info" | "neutral";
const tones: Record<BadgeTone, string> = {
  accent: "bg-accent text-accent-foreground",
  success: "bg-success-surface text-success",
  warning: "bg-warning-surface text-warning",
  danger: "bg-danger-surface text-danger",
  info: "bg-info-surface text-info",
  neutral: "bg-surface text-foreground",
};
export function Badge({ tone = "neutral", className = "", children }: {
  tone?: BadgeTone; className?: string; children: React.ReactNode;
}) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-px text-[11px] font-bold leading-4 ${tones[tone]} ${className}`}>{children}</span>;
}
