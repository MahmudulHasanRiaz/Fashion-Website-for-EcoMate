"use client";
import { useState } from "react";
import { fetchJson } from "@/lib/fetch-json";
import { BD_PHONE_HINT, isValidBdPhone } from "@/lib/phone";

/** Contact form — sends to the store email via admin SMTP settings.
 *  If email is not set up, the API says so plainly and the page's phone /
 *  WhatsApp options remain the way to reach the store (no dead end). */
export function ContactForm() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const inputCls = "mt-1 min-h-11 w-full rounded-md border border-border bg-background px-3 py-2.5 text-base outline-none focus-visible:outline-2 focus-visible:outline-brand";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) { setError("Please enter your name."); return; }
    if (!phone.trim() && !email.trim()) { setError("Please add your mobile number or email so we can reply."); return; }
    if (phone.trim() && !isValidBdPhone(phone)) { setError(BD_PHONE_HINT); return; }
    if (message.trim().length < 5) { setError("Please write a short message."); return; }
    setBusy(true);
    try {
      const res = await fetchJson<{ ok: boolean }>("/api/contact", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, phone, email, message }),
      });
      if (!res.ok) { setError(res.error); return; }
      setSent(true);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <p role="status" className="rounded-xl bg-surface p-5 text-sm font-medium">
        Thank you, {name.split(" ")[0]}. Your message has been sent — we will reply as soon as we can.
      </p>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="block text-sm font-medium">Name</label>
          <input id="contact-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Your name" />
        </div>
        <div>
          <label htmlFor="contact-phone" className="block text-sm font-medium">Mobile number</label>
          <input id="contact-phone" autoComplete="tel" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="01XXXXXXXXX" />
        </div>
      </div>
      <div>
        <label htmlFor="contact-email" className="block text-sm font-medium">Email (optional)</label>
        <input id="contact-email" autoComplete="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="you@example.com" />
      </div>
      <div>
        <label htmlFor="contact-message" className="block text-sm font-medium">Message</label>
        <textarea id="contact-message" rows={4} value={message} onChange={(e) => setMessage(e.target.value)}
          className={inputCls} placeholder="How can we help? Include your order number if you have one." />
      </div>
      {error ? <p role="alert" className="text-sm font-medium text-accent">{error}</p> : null}
      <button disabled={busy}
        className="min-h-11 rounded-full bg-brand px-7 py-3 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60">
        {busy ? "Sending..." : "Send message"}
      </button>
    </form>
  );
}
