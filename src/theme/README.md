# Theme layer
Design tokens (tokens.css) + replaceable presentation. A whole new look must be
possible by changing this layer + components/ without touching commerce/ or bridge/.

## Design system (Phase B)
- `tokens.css` is the only place raw colours live: brand/accent (+hover/active/
  foreground), surfaces, semantic success/warning/danger/info, ring/disabled,
  type scale, spacing, radius, shadow, z-index (sticky < dropdown < drawer <
  dialog < toast), motion. Light + dark; dark brand/accent are lightened
  derivations so text stays AA on near-black.
- Admin custom colours are inlined as `--brand-custom` / `--accent-custom`
  (app/layout.tsx), never `--brand`/`--accent`, so dark derivations still apply.
  Defaults (Boss 2026-12-11): neutral black/white brand base, fresher vibrant rose accent `#e11d48`. Accent = sale/
  wishlist only; errors use danger, success uses success.
- Fonts: curated set loaded via next/font (Inter default; Manrope, DM Sans,
  Fraunces/Playfair editorial headings, System). Admin setting stores one id
  from `theme/fonts.ts` — never free text. `data-font` on <html> picks the stack.
- Theme mode: store setting (system/light/dark) is the default, resolved
  pre-paint; the discreet toggle (header/footer/admin) overrides per visitor
  and persists in localStorage `theme-preference`.
- Storefront recipes (container scale wide/content/transactional/narrow,
  card, summary, alert, chip, breadcrumb, pagination, qty stepper,
  tabular-nums) live in `src/components/storefront/recipes.ts`; per-page
  loading mirrors in `src/components/storefront/skeletons.tsx`. Radius
  scale is mapped in `globals.css` @theme (<=10px controls/cards).
- Primitives live in `src/components/ui/` (Button/SubmitButton, Input, Field,
  Card, Badge, EmptyState, Skeleton, Toast/FeedbackBanner, ConfirmButton
  dialog, SearchableSelect combobox, ThemeToggle; shared classes in
  `ui/classes.ts`). Admin imports re-export from `components/admin/ui.tsx`.
  Rules baked in: >=44px tap targets, >=16px inputs, focus-visible ring,
  hover/active/disabled/pending states, reduced-motion respected.
