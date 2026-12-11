"use client";
import { ErrorState } from "@/components/ui/segment-states";
export default function ErrorPage(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <main><ErrorState {...props} homeHref="/admin/login" homeLabel="Go to admin sign in" /></main>;
}
