# Site copy — admin-configurable storefront text

All merchant copy on the storefront is editable in **Admin → Content →
Site copy** (manager role and above). Hero slides, homepage sections,
banners, testimonials, store locations and CMS/legal pages stay where they
were: **Admin → Content → Homepage blocks / Pages**. Store name, contact
details, hours, socials and SEO title/description stay in
**Admin → Settings → Store**; delivery charges/zones and manual gateways in
Settings → Delivery/Payment (their names/instructions are the checkout copy).

## How it works

- Fields, groups, labels and seeded defaults live in
  `src/features/content/site-content.ts` (`DEFAULT_SITE_CONTENT` +
  `SITE_CONTENT_GROUPS`). The admin form is generated from that registry —
  adding a field there (plus rendering it) is the whole recipe.
- Saved copy is one JSON value under the `site_content` key in the existing
  key-value `settings` table. No migration.
- Defaults are a seed, never an overwrite: a stored merchant value always
  wins, including a deliberately emptied field. Empty = the element hides
  gracefully (announcement bar, trust item, footer line, heading, …).
- Placeholders filled at render: `{store}`, `{amount}`, `{gateways}`,
  `{year}`.
- Server components read `config.content` from `loadStoreConfig()`;
  client components use `useSiteContent()` (`SiteContentProvider`, mounted
  in the storefront layout).

Groups: announcement bar · hero fallback & buttons · homepage trust strip ·
homepage sections · footer · delivery/COD/checkout lines · contact page ·
empty states · SEO fallback.

## Hero placeholder rule

Bundled demo placeholders (`/demo/*.svg`) are product-card art and are
**never rendered behind hero/section copy** (`heroImageSrc()` in
`HeroCarousel.tsx` treats them as "no image" → designed gradient panel).
Older copies of those SVGs baked the product name into the image, which
showed through behind the headline. Seeded demo hero blocks therefore carry
no image, the demo SVGs contain no text, and the service-worker cache
version was bumped to evict old copies. A merchant's real uploaded/linked
hero photo is unaffected; the Content admin warns when a hero block points
at a demo placeholder.

## Intentionally code-level (not merchant copy)

These stay in code because they are interface mechanics, not store copy —
changing them per-store would break consistency/accessibility, and several
are tied to behaviour (validation, statuses, legal flow):

- Button/action verbs and nav labels: "Add to bag", "Shop all", "Sale",
  "Categories", "Checkout", "Place order", bottom-nav and header labels,
  filter/sort labels, pagination.
- Form field labels, placeholders and validation/error messages
  (checkout, account, contact form, search).
- Aria labels, sr-only text, loading/skeleton text.
- Order/payment status names and the order timeline wording.
- Dynamic sentences built around live data (counts, query echo, filter
  summaries, "No products match …" filter guidance, search result counts).
- Auth/setup/admin UI text, offline page (`public/offline.html`, static by
  necessity), account-email templates (`src/server/mail.ts`).
- Legal/policy page *titles* in footer/drawer come from the editable CMS
  pages themselves.

## Known wiring still to thread (fields + defaults already exist)

`deliveryEta`, `codLine`, `pdpExchangeLine`, `checkoutConfirmNote` and
`checkoutConfirmNoteCod` are editable and already drive the bag/cart
drawer; the product page (`ProductPurchase`) and checkout form
(`CheckoutForm`) still render the seeded defaults via
`deliverySummaryLines()` until those components pass
`content` (from `useSiteContent()`) into the call — a one-line change in
each, owned by the PDP/checkout workstream.
