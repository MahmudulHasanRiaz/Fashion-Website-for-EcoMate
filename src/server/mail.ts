import { loadRawSetting } from "./settings/load";
import { assertPublicHost } from "./ssrf";
import { decryptSecret } from "@/lib/crypto";

export interface SmtpConfig {
  host: string; port: number; user: string; passEnc?: string; from: string; secure: boolean;
}

export type SendMailResult =
  | { sent: true }
  | { sent: false; reason: "unconfigured" | "failed" };

/** Send via the store's admin-configured SMTP. Never throws: callers decide
 *  how to degrade (password reset stays silent, contact form explains). */
export async function sendStoreEmail(input: {
  to: string; subject: string; text: string; html?: string; replyTo?: string;
}): Promise<SendMailResult> {
  const cfg = await loadRawSetting<SmtpConfig>("smtp").catch(() => null);
  if (!cfg?.host || !cfg.user || !cfg.passEnc) return { sent: false, reason: "unconfigured" };
  try {
    await assertPublicHost(cfg.host);
    const nodemailer = (await import("nodemailer")).default;
    const transport = nodemailer.createTransport({
      host: cfg.host, port: cfg.port, secure: cfg.secure,
      // Never send credentials over a plaintext connection.
      requireTLS: !cfg.secure,
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
      auth: { user: cfg.user, pass: decryptSecret(cfg.passEnc) },
    });
    await transport.sendMail({
      from: cfg.from || cfg.user, to: input.to, replyTo: input.replyTo,
      subject: input.subject, text: input.text, html: input.html,
    });
    return { sent: true };
  } catch {
    return { sent: false, reason: "failed" };
  }
}

export async function isSmtpConfigured(): Promise<boolean> {
  const cfg = await loadRawSetting<SmtpConfig>("smtp").catch(() => null);
  return Boolean(cfg?.host && cfg.user && cfg.passEnc);
}

const esc = (v: string) => v.replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Branded account email (password reset / email verification). Plain,
 *  store-named, English, with expiry + ignore-if-not-you guidance. */
export function buildAuthEmail(input: {
  storeName: string; kind: "reset" | "verify"; name?: string; url: string;
  supportEmail?: string;
}): { subject: string; text: string; html: string } {
  const store = input.storeName || "Fashion Store";
  const action = input.kind === "reset" ? "Reset your password" : "Verify your email";
  const intro = input.kind === "reset"
    ? `We received a request to reset your ${store} password.`
    : `Please confirm this email address for your ${store} account.`;
  const expiry = input.kind === "reset" ? "This link is valid for 1 hour." : "This link expires soon.";
  const support = input.supportEmail ? `Need help? Contact us at ${input.supportEmail}.` : "";
  const text = [
    `Hello ${input.name || "there"},`, "", intro,
    `${action}:`, input.url, "", expiry,
    "If you did not ask for this, you can ignore this email.",
    ...(support ? ["", support] : []), "", `— ${store}`,
  ].join("\n");
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#111;line-height:1.5">
<div style="max-width:520px;margin:0 auto;padding:24px">
<p style="font-size:18px;font-weight:700">${esc(store)}</p>
<p>Hello ${esc(input.name || "there")},</p>
<p>${esc(intro)}</p>
<p><a href="${esc(input.url)}" style="display:inline-block;background:#111;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${esc(action)}</a></p>
<p style="font-size:13px;color:#555">Or open this link: ${esc(input.url)}</p>
<p style="font-size:13px;color:#555">${esc(expiry)} If you did not ask for this, you can ignore this email.</p>
${support ? `<p style="font-size:13px;color:#555">${esc(support)}</p>` : ""}
</div></body></html>`;
  return { subject: `${action} — ${store}`, text, html };
}
