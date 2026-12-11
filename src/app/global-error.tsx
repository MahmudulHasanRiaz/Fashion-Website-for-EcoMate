"use client";
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", padding: 24, textAlign: "center" }}>
      <h1>Something went wrong</h1>
      <p>Please try again in a moment.</p>
      <button type="button" onClick={reset} style={{ minHeight: 44, padding: "10px 20px", borderRadius: 9999 }}>Try again</button>
    </body></html>
  );
}
