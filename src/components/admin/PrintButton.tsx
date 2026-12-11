"use client";
import { adminButtonClasses } from "@/components/ui/classes";
export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className={`${adminButtonClasses("primary")} mt-2 print:hidden`}>Print</button>;
}
