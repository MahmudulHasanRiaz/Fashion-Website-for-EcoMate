"use client";
import { useMemo, useState } from "react";
import { authClient } from "@/server/auth/client";
import { encodeQr } from "@/lib/qr";
import { Field, adminButtonClasses, alertCls, btnCls, btnGhost, inputCls } from "./ui";

/** QR rendered locally as SVG from the otpauth URI — no external service. */
function QrCode({ value }: { value: string }) {
  const matrix = useMemo(() => encodeQr(value), [value]);
  if (!matrix) return null;
  const size = matrix.length;
  const quiet = 4;
  const path = matrix.flatMap((row, y) =>
    row.map((dark, x) => (dark ? `M${x + quiet} ${y + quiet}h1v1h-1z` : "")).join(""),
  ).join("");
  return (
    <svg role="img" aria-label="QR code for authenticator app setup"
      viewBox={`0 0 ${size + quiet * 2} ${size + quiet * 2}`}
      className="h-48 w-48 rounded-lg border border-border bg-white p-0" shapeRendering="crispEdges">
      <rect width={size + quiet * 2} height={size + quiet * 2} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}

function secretFromUri(uri: string): string {
  try { return new URL(uri).searchParams.get("secret") ?? ""; } catch { return ""; }
}

export function TwoFactorPanel({ enabled }: { enabled: boolean }) {
  const [password, setPassword] = useState("");
  const [totpURI, setTotpURI] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [busy, setBusy] = useState(false);
  const secret = secretFromUri(totpURI);
  const qrFits = useMemo(() => (totpURI ? encodeQr(totpURI) !== null : false), [totpURI]);

  async function enable() {
    setBusy(true);
    try {
      const res = await authClient.twoFactor.enable({ password });
      if (res.error) setMsg(res.error.message ?? "Could not enable 2FA.");
      else {
        setTotpURI(res.data && "totpURI" in res.data ? res.data.totpURI : "");
        setBackupCodes(res.data && "backupCodes" in res.data && Array.isArray(res.data.backupCodes) ? res.data.backupCodes : []);
        setMsg("Scan the QR code with your authenticator app, save the backup codes somewhere safe, then enter a code to verify.");
      }
    } catch { setMsg("Could not enable 2FA. Check your connection and try again."); }
    finally { setBusy(false); }
  }
  async function verify() {
    setBusy(true);
    try {
      const res = await authClient.twoFactor.verifyTotp({ code });
      setMsg(res.error ? (res.error.message ?? "Invalid code.") : "2FA is on.");
      if (!res.error) { setTotpURI(""); setCode(""); }
    } catch { setMsg("Could not verify. Check your connection and try again."); }
    finally { setBusy(false); }
  }
  async function disable() {
    setBusy(true);
    try {
      const res = await authClient.twoFactor.disable({ password });
      setMsg(res.error ? (res.error.message ?? "Could not disable 2FA.") : "2FA is off.");
      if (!res.error) setConfirmDisable(false);
    } catch { setMsg("Could not disable 2FA. Check your connection and try again."); }
    finally { setBusy(false); }
  }
  return (
    <div className="grid gap-3 text-sm">
      <p>Two-factor authentication: <strong>{enabled ? "On" : "Off"}</strong> (optional, recommended for Owners)</p>
      <Field label="Your password" htmlFor="two-factor-password">
        <input id="two-factor-password" autoComplete="current-password" type="password" value={password}
          onChange={(e) => setPassword(e.target.value)} className={inputCls} />
      </Field>
      {totpURI && (
        <div className="grid justify-items-center gap-3 rounded-lg border border-border bg-surface p-4 sm:justify-items-start">
          {qrFits ? <QrCode value={totpURI} /> : (
            <p className="text-sm font-medium">This setup link is too long for a QR code — enter the secret manually instead.</p>
          )}
          {secret && (
            <p className="text-xs text-muted-foreground">
              Cannot scan? Enter this secret manually in your authenticator app:
              <span className="mt-1 block break-all rounded-md bg-background p-2 font-mono text-sm text-foreground">{secret}</span>
            </p>
          )}
        </div>
      )}
      {backupCodes.length > 0 && (
        <div className="rounded-md bg-surface p-3 text-xs">
          <p className="font-semibold">Backup codes (shown once — store them safely):</p>
          <p className="mt-1 grid grid-cols-2 gap-1 font-mono tabular-nums">{backupCodes.map((c) => <span key={c}>{c}</span>)}</p>
        </div>
      )}
      {totpURI && (
        <div className="flex flex-wrap gap-2">
          <div className="min-w-40 flex-1">
            <Field label="6-digit code from the app" htmlFor="two-factor-code">
              <input id="two-factor-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]*"
                value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" className={inputCls} />
            </Field>
          </div>
          <button type="button" onClick={verify} disabled={busy || code.length < 6} className={`${btnCls} self-end disabled:opacity-60`}>
            {busy ? "Verifying…" : "Verify"}
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {!enabled && !totpURI && (
          <button type="button" onClick={enable} disabled={busy || !password} className={`${btnCls} disabled:opacity-60`}>
            {busy ? "Working…" : "Enable 2FA"}
          </button>
        )}
        {enabled && !confirmDisable && (
          <button type="button" onClick={() => setConfirmDisable(true)} className={btnGhost}>Disable 2FA</button>
        )}
      </div>
      {enabled && confirmDisable && (
        <div role="alertdialog" aria-label="Confirm disabling two-factor authentication"
          className="rounded-lg border border-danger bg-danger-surface p-4">
          <p className="font-semibold">Disable two-factor authentication?</p>
          <p className="mt-1 text-muted-foreground">
            Your account will be protected by password only. Enter your password above, then confirm.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setConfirmDisable(false)} className={btnGhost}>Keep 2FA on</button>
            <button type="button" onClick={disable} disabled={busy || !password}
              className={`${adminButtonClasses("danger")} disabled:opacity-60`}>
              {busy ? "Working…" : "Confirm disable"}
            </button>
          </div>
        </div>
      )}
      {msg && <p role="status" className={alertCls("neutral")}>{msg}</p>}
    </div>
  );
}
