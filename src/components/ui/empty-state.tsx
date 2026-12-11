import Link from "next/link";
import { buttonClasses } from "./classes";
export function EmptyState({ title, body, actionHref, actionLabel }: {
  title: string; body?: string; actionHref?: string; actionLabel?: string;
}) {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed border-border-strong bg-surface/60 px-6 py-12 text-center">
      <p className="text-lg font-bold">{title}</p>
      {body ? <p className="mt-2 max-w-sm text-sm text-muted-foreground">{body}</p> : null}
      {actionHref && actionLabel ? <Link href={actionHref} className={buttonClasses("primary", "mt-5")}>{actionLabel}</Link> : null}
    </div>
  );
}
