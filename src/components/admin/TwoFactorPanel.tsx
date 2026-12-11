"use client";
import { useState } from "react";
import { authClient } from "@/server/auth/client";
import { Field, btnCls, btnGhost, inputCls } from "./ui";
export function TwoFactorPanel({ enabled }: { enabled: boolean }) {
  const [password, setPassword] = useState("");
  const [totpURI, setTotpURI] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  async function enable() {
    const res = await authClient.twoFactor.enable({ password });
    if (res.error) setMsg(res.error.message ?? "Could not enable 2FA.");
    else {
      setTotpURI(res.data && "totpURI" in res.data ? res.data.totpURI : "");
      setBackupCodes(res.data && "backupCodes" in res.data && Array.isArray(res.data.backupCodes) ? res.data.backupCodes : []);
      setMsg("Scan the secret in your authenticator app, save the backup codes somewhere safe, then enter a code to verify.");
    }
  }
  async function verify() {
    const res = await authClient.twoFactor.verifyTotp({ code });
    setMsg(res.error ? (res.error.message ?? "Invalid code.") : "2FA is on.");
  }
  async function disable() {
    const res = await authClient.twoFactor.disable({ password });
    setMsg(res.error ? (res.error.message ?? "Could not disable 2FA.") : "2FA is off.");
  }
  return <div className="grid gap-3 text-sm">
    <p>Two-factor authentication: <strong>{enabled ? "On" : "Off"}</strong> (optional, recommended for Owners)</p>
    <Field label="Your password" htmlFor="two-factor-password"><input id="two-factor-password" autoComplete="current-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" className={inputCls} /></Field>
    {totpURI && <p className="break-all rounded-md bg-surface p-2 text-xs">{totpURI}</p>}
    {backupCodes.length > 0 && <div className="rounded-md bg-surface p-2 text-xs">
      <p className="font-semibold">Backup codes (shown once — store them safely):</p>
      <p className="mt-1 grid grid-cols-2 gap-1 font-mono">{backupCodes.map((c) => <span key={c}>{c}</span>)}</p>
    </div>}
    {totpURI && <div className="flex gap-2">
      <input aria-label="6-digit code" autoComplete="one-time-code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" className={inputCls} />
      <button onClick={verify} className={btnCls}>Verify</button></div>}
    <div className="flex gap-2">
      {!enabled && <button onClick={enable} className={btnCls}>Enable 2FA</button>}
      {enabled && <button onClick={disable} className={btnGhost}>Disable 2FA</button>}
    </div>
    {msg && <p role="status" className="font-medium">{msg}</p>}
  </div>;
}
