"use client";
import { ErrorState } from "@/components/ui/segment-states";
export default function ErrorPage(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorState {...props} homeHref="/admin" homeLabel="Go to dashboard" />;
}
