"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/server/auth/client";
import { PasswordField } from "@/components/PasswordField";
import { NETWORK_ERROR } from "@/lib/fetch-json";
import { adminButtonClasses, inputCls } from "@/components/ui/classes";
import { AdminAlert, fieldLabelCls } from "@/components/admin/ui";

const btnCls = adminButtonClasses("primary", "mt-5 w-full");
const cardCls = "w-full max-w-sm rounded-lg border border-border bg-surface-raised p-5 shadow-sm sm:p-6";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // 2FA challenge step: set when Better Auth answers twoFactorRedirect.
  const [challenge, setChallenge] = useState(false);
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [code, setCode] = useState("");

  function enterAdmin() {
    router.push("/admin");
    router.refresh();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data, error } = await authClient.signIn.email({ email: email.trim(), password });
      if (error) {
        setError(error.message ?? "Sign-in failed");
        return;
      }
      if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
        setChallenge(true);
        return;
      }
      enterAdmin();
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const trimmed = code.trim();
    try {
      const { error } = useBackupCode
        ? await authClient.twoFactor.verifyBackupCode({ code: trimmed })
        : await authClient.twoFactor.verifyTotp({ code: trimmed });
      if (error) {
        setError(error.message ?? "Invalid code. Try again.");
        return;
      }
      enterAdmin();
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  if (challenge) {
    return (
      <main className="grid min-h-[calc(100dvh-3.5rem)] place-items-center px-4 py-6">
        <form onSubmit={verify} className={cardCls}>
          <h1 className="text-xl font-bold">Two-factor authentication</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {useBackupCode
              ? "Enter one of your backup codes. Each code works once."
              : "Enter the 6-digit code from your authenticator app."}
          </p>
          <label className="mt-5 block">
            <span className={fieldLabelCls}>{useBackupCode ? "Backup code" : "Authentication code"}</span>
            <input
              required
              autoFocus
              autoComplete="one-time-code"
              inputMode={useBackupCode ? "text" : "numeric"}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className={inputCls}
            />
          </label>
          {error ? <AdminAlert tone="danger" className="mt-4">{error}</AdminAlert> : null}
          <button disabled={busy} className={btnCls}>
            {busy ? "Verifying..." : "Verify"}
          </button>
          <button
            type="button"
            onClick={() => {
              setUseBackupCode(!useBackupCode);
              setCode("");
              setError("");
            }}
            className="mt-4 flex min-h-11 w-full items-center justify-center text-center text-sm font-medium text-muted-foreground underline"
          >
            {useBackupCode ? "Use authenticator app code instead" : "Lost your phone? Use a backup code"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="grid min-h-[calc(100dvh-3.5rem)] place-items-center px-4 py-6">
      <form onSubmit={submit} className={cardCls}>
        <h1 className="text-xl font-bold">Store Admin</h1>
        <p className="mt-1 text-sm text-muted-foreground">Sign in to manage your store.</p>
        <label className="mt-5 block">
          <span className={fieldLabelCls}>Email</span>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </label>
        <div className="mt-4">
          <PasswordField id="admin-password" value={password} onChange={setPassword} />
        </div>
        {error ? <AdminAlert tone="danger" className="mt-4">{error}</AdminAlert> : null}
        <button disabled={busy} className={btnCls}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
        <Link href="/forgot-password?for=admin"
          className="mt-2 inline-flex min-h-11 items-center text-sm font-medium underline">
          Forgot password?
        </Link>
      </form>
    </main>
  );
}
