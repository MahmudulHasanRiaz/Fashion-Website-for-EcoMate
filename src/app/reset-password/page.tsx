"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/server/auth/client";
import { PasswordField, PASSWORD_HINT } from "@/components/PasswordField";
import { NETWORK_ERROR } from "@/lib/fetch-json";

function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const linkError = params.get("error");
  const isAdmin = params.get("for") === "admin";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) { setError("Passwords do not match."); return; }
    setBusy(true);
    setError("");
    try {
      const res = await authClient.resetPassword({ newPassword: password, token });
      if (res.error) {
        setError("This reset link is invalid or has expired. Please request a new one.");
        return;
      }
      setDone(true);
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  const signInHref = isAdmin ? "/admin/login" : "/account";
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border p-6">
        <h1 className="text-xl font-bold">Choose a new password</h1>
        {done ? (
          <div className="mt-3 space-y-3 text-sm text-muted-foreground">
            <p role="status">Your password has been reset. You can now sign in with the new password.</p>
            <Link href={signInHref}
              className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 py-3 font-semibold text-brand-foreground">
              Sign in
            </Link>
          </div>
        ) : !token || linkError ? (
          <div className="mt-3 space-y-3 text-sm text-muted-foreground">
            <p role="alert">This reset link is invalid or has expired.</p>
            <Link href={`/forgot-password${isAdmin ? "?for=admin" : ""}`}
              className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 py-3 font-semibold text-brand-foreground">
              Request a new link
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <PasswordField id="reset-password" label="New password" value={password} onChange={setPassword}
              autoComplete="new-password" minLength={8} hint={PASSWORD_HINT} />
            <PasswordField id="reset-confirm" label="Confirm new password" value={confirm} onChange={setConfirm}
              autoComplete="new-password" minLength={8} />
            {error ? <p role="alert" className="text-sm font-medium text-accent">{error}</p> : null}
            <button disabled={busy}
              className="min-h-11 w-full rounded-full bg-brand py-3 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60">
              {busy ? "Resetting..." : "Reset password"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading...</main>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
