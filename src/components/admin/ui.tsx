/**
 * Admin design-system entry point. Primitives live in src/components/ui/;
 * this module re-exports them (existing admin imports keep working) and adds
 * admin-only composition (PageHeader, SavedBanner).
 */
export { btnCls, btnGhost, btnDanger, inputCls, buttonClasses, adminButtonClasses } from "@/components/ui/classes";
export { Button, SubmitButton } from "@/components/ui/button";
export { Input, Textarea, Select } from "@/components/ui/input";
export { Field } from "@/components/ui/field";
export { Card } from "@/components/ui/card";
export { Badge } from "@/components/ui/badge";
export { EmptyState } from "@/components/ui/empty-state";
export { ConfirmButton } from "@/components/ui/confirm-dialog";
export { SearchableSelect } from "@/components/ui/searchable-select";
export { FeedbackBanner } from "@/components/ui/toast";
import { FeedbackBanner } from "@/components/ui/toast";

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
/** Create/update/delete feedback: role=status, dismissible, URL cleaned. */
export function SavedBanner({ saved, message = "Saved." }: { saved?: string; message?: string }) {
  return <FeedbackBanner show={saved} message={message} />;
}
