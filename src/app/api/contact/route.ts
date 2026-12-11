import { rateLimitDb, clientIp, tooManyRequests } from "@/server/rate-limit";
import { loadStoreConfig } from "@/server/settings/load";
import { sendStoreEmail } from "@/server/mail";
import { isValidBdPhone, normalizePhone } from "@/lib/phone";
import { BodyTooLargeError, bodyTooLarge, forbiddenOrigin, originAllowed, readJsonCapped } from "@/server/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  if (!(await rateLimitDb("contact", clientIp(req), 5, 600_000))) return tooManyRequests();
  let body: Record<string, unknown>;
  try { body = (await readJsonCapped(req)) ?? {}; }
  catch (e) { if (e instanceof BodyTooLargeError) return bodyTooLarge(); body = {}; }
  const name = String(body.name ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  const email = String(body.email ?? "").trim();
  const message = String(body.message ?? "").trim();
  if (!name || name.length > 120)
    return Response.json({ error: "Please enter your name." }, { status: 400 });
  if (!phone && !email)
    return Response.json({ error: "Please add your mobile number or email so we can reply." }, { status: 400 });
  if (phone && !isValidBdPhone(phone))
    return Response.json({ error: "Enter a valid mobile number, e.g. 01712345678" }, { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return Response.json({ error: "Please enter a valid email address." }, { status: 400 });
  if (message.length < 5 || message.length > 2000)
    return Response.json({ error: "Please write a short message." }, { status: 400 });

  const config = await loadStoreConfig();
  if (!config.storeEmail) {
    return Response.json(
      { error: "Messages are not set up on this store yet. Please call or WhatsApp the store instead." },
      { status: 503 },
    );
  }
  const result = await sendStoreEmail({
    to: config.storeEmail,
    replyTo: email || undefined,
    subject: `Website message from ${name}`,
    text: [
      `Name: ${name}`,
      phone ? `Mobile: ${normalizePhone(phone)}` : null,
      email ? `Email: ${email}` : null,
      "",
      message,
    ].filter(Boolean).join("\n"),
  });
  if (!result.sent) {
    return Response.json(
      { error: "Your message could not be sent right now. Please call or WhatsApp the store instead." },
      { status: 503 },
    );
  }
  return Response.json({ ok: true });
}
