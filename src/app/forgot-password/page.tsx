"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/server/auth/client";
import { NETWORK_ERROR } from "@/lib/fetch-json";

function ForgotPasswordForm() {
  const params = useSearchParams();
  const isAdmin = params.get("for") === "admin";
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}/reset-password${isAdmin ? "?for=admin" : ""}`,
      });
      if (res.error) {
        setError(res.error.message ?? "Could not send the reset email. Please try again.");
        return;
      }
      setSent(true);
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border p-6">
        <h1 className="text-xl font-bold">Forgot password</h1>
        {sent ? (
          <div className="mt-3 space-y-3 text-sm text-muted-foreground">
            <p role="status">
              If an account exists for <span className="font-medium text-foreground">{email}</span>,
              a password reset link is on its way. Check your inbox and spam folder.
            </p>
            <p>
              No email after a few minutes? Email may not be set up on this store yet —
              please contact the store{isAdmin ? " owner" : ""} for help resetting your password.
            </p>
            <Link href={isAdmin ? "/admin/login" : "/account"}
              className="inline-flex min-h-11 items-center font-semibold text-foreground underline">
              Back to sign in
            </Link>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              Enter your account email and we will send you a link to choose a new password.
            </p>
            <form onSubmit={submit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="forgot-email" className="block text-sm font-medium">Email</label>
                <input id="forgot-email" type="email" required autoComplete="email" value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-md border border-border bg-background px-3 py-2.5 text-base outline-none focus-visible:outline-2 focus-visible:outline-brand" />
              </div>
              {error ? <p role="alert" className="text-sm font-medium text-accent">{error}</p> : null}
              <button disabled={busy}
                className="min-h-11 w-full rounded-full bg-brand py-3 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60">
                {busy ? "Sending..." : "Send reset link"}
              </button>
            </form>
            <Link href={isAdmin ? "/admin/login" : "/account"}
              className="mt-3 inline-flex min-h-11 items-center text-sm font-medium underline">
              Back to sign in
            </Link>
          </>
        )}
      </div>
    </main>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading...</main>}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
