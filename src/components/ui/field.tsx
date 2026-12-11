import { labelCls } from "./classes";
/**
 * Label + control + hint/error. With `htmlFor`, label is explicitly linked;
 * without it, the label wraps the control (implicit association) so existing
 * admin forms stay labelled. Never placeholder-only.
 */
export function Field({ label, htmlFor, hint, error, children, className = "" }: {
  label: string; htmlFor?: string; hint?: string; error?: string;
  children: React.ReactNode; className?: string;
}) {
  const extras = (
    <>
      {hint && !error ? <span className="mt-1 block text-xs text-muted-foreground">{hint}</span> : null}
      {error ? <span role="alert" className="mt-1 block text-sm font-medium text-danger">{error}</span> : null}
    </>
  );
  if (htmlFor) return (
    <div className={className}>
      <label htmlFor={htmlFor} className={labelCls}>{label}</label>
      {children}{extras}
    </div>
  );
  return (
    <label className={`block ${className}`}>
      <span className={labelCls}>{label}</span>
      {children}{extras}
    </label>
  );
}
