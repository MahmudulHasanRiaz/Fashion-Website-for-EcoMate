"use client";
import Link from "next/link";
import { buttonClasses } from "./classes";

/** Shared error recovery: keeps navigation, offers retry + safe exits. */
export function ErrorState({ error, reset, homeHref = "/", homeLabel = "Go to homepage" }: {
  error: Error & { digest?: string }; reset: () => void; homeHref?: string; homeLabel?: string;
}) {
  return (
    <div className="mx-auto grid max-w-xl place-items-center px-4 py-8 text-center sm:py-10">
      <p className="text-sm font-bold uppercase tracking-widest text-danger">Something went wrong</p>
      <h1 className="mt-2">This page could not load</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Please try again. If it keeps happening, check your connection and come back in a moment.
        {error.digest ? <span className="mt-1 block text-xs">Reference: {error.digest}</span> : null}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={reset} className={buttonClasses("primary")}>Try again</button>
        <Link href={homeHref} className={buttonClasses("outline")}>{homeLabel}</Link>
      </div>
    </div>
  );
}
export function NotFoundState({ homeHref = "/", homeLabel = "Go to homepage", shopHref }: {
  homeHref?: string; homeLabel?: string; shopHref?: string;
}) {
  return (
    <div className="mx-auto grid max-w-xl place-items-center px-4 py-8 text-center sm:py-10">
      <p className="text-display font-bold text-brand">404</p>
      <h1 className="mt-2">Page not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">The page you are looking for may have moved or no longer exists.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link href={homeHref} className={buttonClasses("primary")}>{homeLabel}</Link>
        {shopHref ? <Link href={shopHref} className={buttonClasses("outline")}>Browse the shop</Link> : null}
      </div>
    </div>
  );
}
