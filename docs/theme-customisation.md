# Theme customisation

There are two levels of customisation:

1. **Admin settings** — brand colour, font, logo, favicon, image ratio and
   light/dark mode. No code, applies immediately. This is enough for most stores.
2. **Full theme replacement** — a developer changes the design in the theme
   layer of the codebase, without touching commerce or bridge logic, so future
   updates still merge cleanly.

## Level 1 — Admin settings

Go to **Admin → Settings → Theme**:

| Setting | What it does |
|---|---|
| Brand colour | Primary brand colour (buttons, highlights). Default `#111111` (near-black fashion base). |
| Accent colour | Secondary accent (e.g. sale badges). Default `#b91c1c`. |
| Colour mode | `Light`, `Dark`, or `System` (follows the visitor's device). There is deliberately no prominent switcher on the storefront; the mode is a store setting. |
| Font | Font family for the whole storefront (modern sans by default, e.g. `Inter, system-ui, sans-serif`). |
| Logo upload / Logo URL | Store logo shown in the header (and on invoices). Upload uses your configured storage (local or R2). |
| Favicon upload / Favicon URL | Browser-tab icon. |
| Product image ratio | Aspect ratio for product cards/gallery, default `3 / 4` (portrait, fashion standard). Use CSS ratio syntax, e.g. `1 / 1` for square. |

Click **Save theme**. Colours, font and ratio are applied as CSS variables at
runtime, so no rebuild or restart is needed.

Related branding elsewhere in Settings: store name, email, phone and address
(**Store** card), SEO title/description, and homepage content (hero slides,
sections, banners) under **Admin → Content**.

## Level 2 — Full theme replacement (developers)

The codebase is layered so the whole look can be replaced without touching
business logic. See [architecture.md](architecture.md) for the full map.

### Safe to change (theme layer)

| Path | Contents |
|---|---|
| `src/theme/` | Design tokens (`tokens.css`) — the only place raw colours live. |
| `src/components/storefront/` | Storefront UI: header, footer, product card, cart drawer, checkout form, etc. |
| `src/components/ui/` | Shared UI primitives. |
| `src/components/admin/` | Admin UI (change only if you also want a different admin look). |
| `src/app/(storefront)/` | Storefront route pages — layout/composition of each page. Keep data-loading calls intact; change markup and styling. |
| `public/` | Static assets (but not `public/uploads/` — that is user media). |

### Do not touch for a re-theme (commerce / bridge / server)

| Path | Why |
|---|---|
| `src/commerce/` | Cart, checkout, pricing, delivery-charge and payment rules (pure logic). |
| `src/bridge/` | EcoMate Bridge v1 protocol: sync, webhooks, tracking switch. |
| `src/server/` | Database schema/migrations, auth, settings loading, storage. |
| `src/features/` | Feature logic/state (cart provider, catalog types, checkout data). Presentation lives in components; logic here is shared. |
| `src/app/api/`, `src/app/bridge/`, `src/app/.well-known/` | API, bridge and discovery endpoints. |
| `src/app/admin/`, `src/app/setup/` | Admin and setup routes (unless intentionally restyling admin). |
| `src/lib/` | Shared utilities (money is integer poisha — never floats). |

Rule of thumb: nothing in the theme layer imports EcoMate protocol details,
and commerce/bridge never import theme code. If your change respects that
boundary, upstream updates to commerce/bridge will merge without conflicts in
your theme files (and vice versa).

### Design tokens / CSS variables

All raw colours live in `src/theme/tokens.css` as CSS variables. Admin theme
settings override the brand variables at runtime (inline style on `<html>`);
the file provides the defaults and the dark palette.

| Variable | Default (light) | Purpose |
|---|---|---|
| `--brand` | `#111111` | Brand/primary colour (admin-overridable) |
| `--brand-foreground` | `#ffffff` | Text/icon colour on brand backgrounds |
| `--accent` | `#b91c1c` | Accent colour (admin-overridable) |
| `--background` | `#ffffff` | Page background |
| `--surface` | `#f7f7f7` | Card/section background |
| `--foreground` | `#111111` | Primary text |
| `--muted-foreground` | `#5f5f5f` | Secondary text |
| `--border` | `#e5e5e5` | Borders/dividers |
| `--product-image-ratio` | `3 / 4` | Product image aspect ratio (admin-overridable) |
| `--font-sans` | system sans stack | Base font family (admin-overridable) |

Components must use these variables (via Tailwind theme utilities such as
`bg-surface`, `text-muted-foreground`, `border-border`) rather than hard-coded
colours — that is what makes admin colour changes and dark mode work
everywhere. When adding new UI, follow the same rule.

### Light / dark

Both modes are supported. Dark values are defined in `tokens.css` under
`[data-theme="dark"]`, and `@media (prefers-color-scheme: dark)` applies them
automatically unless light is forced. The admin **Colour mode** setting
(`light` / `dark` / `system`) decides which applies; there is no prominent
storefront switcher by design. When you restyle, check every screen in both
modes — especially text on `--brand` (use `--brand-foreground`) and muted text
on `--surface`.

### Practical guidance

- Keep the storefront mobile-first and light: server components by default,
  client JavaScript only where interaction needs it. Homepage client JS budget
  is < 120 KB gzip (see architecture.md).
- Product images are portrait by default; if you change the ratio in admin,
  make sure uploaded/seeded imagery still crops well.
- One language per page: the storefront and admin are English; do not mix
  languages in labels.
- After theme changes run `npm run build`, `npm run lint` and `npm run test`
  before deploying (see [updating.md](updating.md) for the deploy steps).
