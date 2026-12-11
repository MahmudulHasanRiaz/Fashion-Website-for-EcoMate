# Admin guide

The admin panel lives at `/admin` on your store domain (e.g.
`https://yourstore.com/admin`). Sign in with the Owner account created in the
setup wizard, or a staff account created by an Owner/Manager. On mobile the
sections are reachable from the bottom navigation; on desktop from the sidebar.

Sections: Dashboard · Orders · Products · Customers · Categories · Content ·
Marketing · Users · Reports · EcoMate · Settings.

## Dashboard

At-a-glance store health:

- **Today orders** and **Today revenue**.
- **Pending orders** needing attention.
- **Out of stock** count and **Published products** count.
- **Payments to verify** (manual gateway payments awaiting verification in
  standalone mode).
- **Reviews to moderate**.
- **EcoMate** connection state: *Connected* or *Standalone*.

## Orders

- List with search/filter by status; columns show order, customer, total,
  payment, status and EcoMate sync state.
- Order statuses match EcoMate's set: Pending, Confirmed, Processing, On hold,
  Shipped, Delivered, Completed, Cancelled, Returned, Refunded.
- Open an order for the detail view: items, customer and address, delivery
  charge, coupon/discount, and payment state (method, gateway, transaction ID,
  sender number for manual payments).
- Update the order status from the detail view. In EcoMate-connected mode,
  orders are delivered to EcoMate by webhook (watch the sync state; failures
  retry automatically — see [ecomate-connection.md](ecomate-connection.md)),
  and cancelled/completed/on-hold changes made in EcoMate flow back here.
- **New order (manual):** Manager/Owner can create a phone/WhatsApp/
  Facebook/walk-in order from **Orders → New order**: search products and
  variants, quantity, customer name/mobile (any BD format, normalised),
  district/thana/address, delivery charge (auto from settings, overridable),
  coupon plus a by-hand discount, COD or manual payment with transaction ID,
  source and note. Blocked numbers and likely duplicates (same phone + items
  in 24 hours) warn and need an explicit confirm. Standalone stock is
  decremented; EcoMate-connected orders sync to EcoMate like website orders.
  Creation is written to the audit log.
- **Invoice print:** from the order detail, open the invoice view and print —
  an A4 invoice with your store name/logo.

## Products

- List with search by name or SKU, filter by status (Published/Draft) and
  category; shows price, stock state and status.
- **New product** / edit: name, slug, SKU, description, price and compare-at
  price, category/brand/tags, images, variants (size/colour combinations with
  their own SKU, price and stock), SEO fields. Prices are entered in taka and
  stored as integer poisha.
- In EcoMate-connected mode the catalogue is managed in EcoMate and synced
  here; edit synced products in EcoMate (see
  [ecomate-connection.md](ecomate-connection.md)). Stock from EcoMate is
  in/out status only.
- **Remove demo data:** if demo data was seeded, a button here removes all of
  it in one click (with confirmation). Your own products are not touched.

## Customers

- List with search by name or phone; shows account type (registered/guest),
  order count and total spent. Open a customer to see their order history.
- **Blocked phone / IP:** block a phone number or IP address (with a reason)
  to stop abusive orders at checkout; unblock from the same screen
  (confirmation required).

## Categories

Manage the catalogue taxonomy: **Categories** (with parent categories for
nesting), **Brands** and **Tags**. In connected mode, categories sync from
EcoMate.

## Content

Everything editorial that is local to this store (in both modes):

- **Pages** — CMS pages (About, policies, etc.): title, content, Draft/Published.
- **Homepage blocks** — hero slides, homepage sections, banners, testimonials
  and store locations. Add a block, set its title/text/image/link, save.
- **Site copy** — announcement bar, hero fallback/buttons, trust strip,
  homepage headings, footer, delivery/COD/checkout lines, contact page and
  empty states. Clear a field to hide that element; edits are never
  overwritten by defaults. See [site-content.md](site-content.md).

## Marketing

- **Coupons** — add a coupon code with type (percent/fixed), value,
  minimum subtotal, maximum discount, usage limit and start/end dates;
  customers apply it at checkout. Editing a coupon keeps the conditions
  you do not change. In connected mode, coupons can
  also be pushed from EcoMate (see
  [ecomate-bridge-extensions.md](ecomate-bridge-extensions.md)).
- **Size charts** — create size charts to show on product pages.
- **Reviews moderation** — anyone can submit a product review; nothing shows
  on the storefront until you **Approve** it here. **Reject** to discard.

## Users & security

- **Staff accounts** with fixed roles:
  - **Owner** — full access, including users, settings and connection keys.
  - **Manager** — day-to-day management below Owner level.
  - **Staff** — limited operational access.
  Role order is Owner > Manager > Staff; actions that need a higher role are
  not available to lower roles.
- **Create staff:** name, email, role and a temporary password (share it
  securely; the user should change it after first sign-in).
- **Set role** / **Deactivate** (with confirmation) for existing users.
  Deactivated users can no longer sign in; their past activity remains.
- **My security** (your own account):
  - Change your password.
  - **Two-factor authentication (2FA):** optional per user. Enable TOTP in the
    security panel, scan the code with an authenticator app, and confirm.
    Keep your recovery codes somewhere safe.
  - **Revoke all my sessions** to sign out everywhere; Owners/Managers can
    revoke another user's sessions.

## Reports

Basic sales reporting (detailed analytics live in EcoMate when connected):

- Orders and revenue for today and recent periods (Asia/Dhaka day
  boundary; cancelled/returned/refunded orders never count as revenue),
  pending/cancelled counts, published product count, and a "Needs
  attention" summary.
- **CSV export:** Export products CSV, Export orders CSV, Export customers CSV
  — downloads for spreadsheets or accounting. They are **not** a backup;
  see the backup/restore drill in [updating.md](updating.md).

## EcoMate

Connection status and checklist, the values to paste into EcoMate (bridge
endpoint, bridge key, webhook secret), EcoMate API base/store key for
contact-check, capabilities and limits, webhook outbox state with
**Retry failed now**, and the sync/webhook log. Full walkthrough:
[ecomate-connection.md](ecomate-connection.md).

## Settings

- **Store** — store name, email, phone, address; currency code and symbol
  (default BDT ৳; follows EcoMate when connected).
- **Theme** — brand/accent colour, colour mode (light/dark/system), font,
  logo and favicon (upload or URL), product image ratio. See
  [theme-customisation.md](theme-customisation.md).
- **Delivery** — two modes, same as EcoMate:
  - *Customer picks option:* named shipping options/zones with charges
    (e.g. Inside Dhaka ৳60, Outside Dhaka ৳120).
  - *Auto by district:* charge is calculated from the customer's district
    (per-district charges with a default), with district and thana/upazila
    fields that can each be enabled and made required or optional.
  - Free-delivery threshold (subtotal at/above which delivery is free;
    0 disables). In connected mode, delivery config can be pushed from EcoMate.
- **Payments** — Cash on delivery on/off; **manual payment gateways**
  (add gateways such as bKash/Nagad with account type Personal/Agent, number
  and customer instructions; each gateway can be switched on/off). In
  connected mode, manual-payment verification happens in EcoMate, not here.
- **Storage** — `local` (default; uploads in `public/uploads/`) or R2/S3:
  driver, endpoint, bucket, access key ID, secret access key and public URL,
  with **Save & test storage** to verify before relying on it. Secrets are
  encrypted at rest and never shown back in plain text.
- **SMTP** — host, port, username, password, from address, with **Save SMTP**
  and **Send test**. SMTP powers account emails: password-reset links and
  email-verification messages for customers and staff. If SMTP is not
  configured, those emails cannot be sent (the forgot-password page says
  so and asks the customer to contact the store) — configure SMTP before
  relying on password reset. Orders still work without it. (Order
  notifications in connected mode come from EcoMate.)
- **SEO** — default SEO title and description. Per-product SEO title/
  description (product editor) win over the defaults on product pages.
  Canonical/OpenGraph/Twitter tags, product + breadcrumb structured data,
  and a sitemap with products/categories/pages are generated automatically
  from `NEXT_PUBLIC_SITE_URL` — set it to your real domain. Private pages
  (admin, account, checkout, search) are never indexed.
- **Tracking** — Meta Pixel ID, TikTok Pixel ID, GA4 ID. What sends from where
  switches automatically between standalone and EcoMate-connected mode (see
  [ecomate-connection.md](ecomate-connection.md#tracking-behaviour-automatic-switch)).
  Pixels run with consent-mode defaults (ad user data/personalisation
  denied) and are disclosed in the privacy policy; there is no consent
  banner (Bangladesh decision — revisit if the law changes).

Every settings card saves independently and reports success or the error.
Destructive actions ask for confirmation.


## Roles, audit log and security

- **Owner** — everything, including Settings, Users, EcoMate connection,
  manual payment gateways (the account customers pay to), storage/SMTP.
- **Manager** — products, categories, content, marketing (coupons),
  payment verification, customers, reports/exports, delivery zones.
  Sensitive manager actions are recorded in the audit log.
- **Staff** — order status updates and review moderation. Customer phone
  is masked and email/full address/invoice are Manager-only.

**Admin → Audit log** (Owner) lists sensitive actions: gateway/coupon
changes, payment verdicts, staff changes, settings and bridge secret
reveal/regeneration. Kept 12 months.

Sensitive Owner actions (reveal/regenerate bridge secrets, disconnect,
create staff, save storage/SMTP) require re-entering your password.
Enable **two-factor authentication** under Users & security — the
dashboard nags until you do — and optionally switch on "Require 2FA for
Owner sensitive actions" there.
