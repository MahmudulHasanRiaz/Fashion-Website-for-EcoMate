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
  to: string; subject: string; text: string; replyTo?: string;
}): Promise<SendMailResult> {
  const cfg = await loadRawSetting<SmtpConfig>("smtp").catch(() => null);
  if (!cfg?.host || !cfg.user || !cfg.passEnc) return { sent: false, reason: "unconfigured" };
  try {
    await assertPublicHost(cfg.host);
    const nodemailer = (await import("nodemailer")).default;
    const transport = nodemailer.createTransport({
      host: cfg.host, port: cfg.port, secure: cfg.secure,
      auth: { user: cfg.user, pass: decryptSecret(cfg.passEnc) },
    });
    await transport.sendMail({
      from: cfg.from || cfg.user, to: input.to, replyTo: input.replyTo,
      subject: input.subject, text: input.text,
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
