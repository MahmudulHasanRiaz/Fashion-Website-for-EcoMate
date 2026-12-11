import { labelCls } from "./classes";
/**
 * Label + control + hint/error. With `htmlFor`, label is explicitly linked;
 * without it, the label wraps the control (implicit association) so existing
 * admin forms stay labelled. Never placeholder-only.
 */
export function Field({ label, htmlFor, hint, error, children, className = "", required = false }: {
  label: string; htmlFor?: string; hint?: string; error?: string;
  children: React.ReactNode; className?: string; required?: boolean;
}) {
  const labelText = required ? <>{label} <span aria-hidden className="text-danger">*</span><span className="sr-only"> (required)</span></> : label;
  const extras = (
    <>
      {hint && !error ? <span className="mt-1 block text-xs leading-snug text-muted-foreground">{hint}</span> : null}
      {error ? <span role="alert" className="mt-1 block text-[13px] font-medium leading-snug text-danger">{error}</span> : null}
    </>
  );
  if (htmlFor) return (
    <div className={className}>
      <label htmlFor={htmlFor} className={labelCls}>{labelText}</label>
      {children}{extras}
    </div>
  );
  return (
    <label className={`block ${className}`}>
      <span className={labelCls}>{labelText}</span>
      {children}{extras}
    </label>
  );
}
