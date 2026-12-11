"use client";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import { buttonClasses, adminButtonClasses, type ButtonVariant } from "./classes";

export function Button({ variant = "primary", admin = false, className = "", type = "button", ...props }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; admin?: boolean }) {
  const cls = admin ? adminButtonClasses(variant, className) : buttonClasses(variant, className);
  return <button type={type} className={cls} {...props} />;
}

/**
 * Submit button for server-action forms: shows pending state and blocks
 * double-submit via useFormStatus. `pendingLabel` defaults to "Saving...".
 */
export function SubmitButton({ variant = "primary", admin = false, className = "", pendingLabel, children, disabled, ...props }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; admin?: boolean; pendingLabel?: string }) {
  const { pending } = useFormStatus();
  const cls = admin ? adminButtonClasses(variant, className) : buttonClasses(variant, className);
  return (
    <button type="submit" className={cls} disabled={pending || disabled} aria-busy={pending || undefined} {...props}>
      {pending ? <><LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden />{pendingLabel ?? "Saving..."}</> : children}
    </button>
  );
}
