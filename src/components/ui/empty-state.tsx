import Link from "next/link";
import { buttonClasses } from "./classes";
export function EmptyState({ title, body, actionHref, actionLabel }: {
  title: string; body?: string; actionHref?: string; actionLabel?: string;
}) {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed border-border-strong bg-surface/60 px-4 py-6 text-center sm:px-6 sm:py-8">
      <p className="text-base font-bold sm:text-lg">{title}</p>
      {body ? <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{body}</p> : null}
      {actionHref && actionLabel ? <Link href={actionHref} className={buttonClasses("primary", "mt-4")}>{actionLabel}</Link> : null}
    </div>
  );
}
