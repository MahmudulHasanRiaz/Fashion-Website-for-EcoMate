"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ArrowRight, ChevronDown, Clock, FileText, Headset, Heart, LayoutGrid, Menu, RotateCcw, ShieldCheck, Tag, Truck, Wallet,
  LayoutDashboard, MessageCircle, PackageSearch, Search, ShoppingBag, Sparkles, User, X,
} from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { formatMoney } from "@/lib/money";
import { containerWide } from "./recipes";
import { BrandLogo } from "@/components/brand/BrandLogo";
import type { BrandLogoSettings } from "@/theme/logo";

export interface HeaderCategory { slug: string; name: string; parentSlug: string | null; count: number }
export interface HeaderPage { slug: string; title: string }

interface CategoryTreeNode extends HeaderCategory { children: CategoryTreeNode[] }

/** Flat category list → nested tree (any depth). Orphans whose parent is
 *  missing surface as roots; cycles cannot hang the walk. Pure. */
export function buildCategoryTree(categories: HeaderCategory[]): CategoryTreeNode[] {
  const bySlug = new Map<string, CategoryTreeNode>(
    categories.map((c) => [c.slug, { ...c, children: [] }]),
  );
  const roots: CategoryTreeNode[] = [];
  for (const node of bySlug.values()) {
    const parent = node.parentSlug ? bySlug.get(node.parentSlug) : undefined;
    if (parent && parent.slug !== node.slug) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

/** Slugs on the path from a root down to `slug` (inclusive) — used to
 *  auto-expand the drawer accordion to the active category. Pure. */
export function ancestorSlugs(categories: HeaderCategory[], slug: string | null): string[] {
  if (!slug) return [];
  const parentOf = new Map(categories.map((c) => [c.slug, c.parentSlug]));
  const path: string[] = [];
  const seen = new Set<string>();
  let current: string | null = slug;
  while (current && parentOf.has(current) && !seen.has(current)) {
    seen.add(current);
    path.unshift(current);
    current = parentOf.get(current) ?? null;
  }
  return path;
}

export const RECENT_SEARCHES_KEY = "recent-searches";
/** Most-recent-first, case-insensitive dedupe, capped. Pure. */
export function mergeRecentSearches(existing: string[], term: string, cap = 6): string[] {
  const clean = term.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!clean) return existing.slice(0, cap);
  return [clean, ...existing.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, cap);
}
function readRecentSearches(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((t): t is string => typeof t === "string").slice(0, 6) : [];
  } catch { return []; }
}
function saveRecentSearch(term: string) {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(mergeRecentSearches(readRecentSearches(), term)));
  } catch { /* private mode */ }
}

interface Suggestions {
  products: { slug: string; name: string; image: string; price: number; compareAtPrice: number | null; category: string }[];
  categories: { slug: string; name: string; count: number }[];
  popular: string[];
}
const EMPTY_SUGGESTIONS: Suggestions = { products: [], categories: [], popular: [] };

/** Debounced (220ms) live suggestions; stale responses are aborted.
 *  Client-side light rate limiting: identical queries are served from a
 *  small in-memory cache (no refetch on reopen/backspace), single
 *  characters never hit the server, and a 429 keeps prior suggestions. */
const suggestionCache = new Map<string, Suggestions>();
function useSuggestions(query: string, enabled: boolean) {
  const [fetched, setFetched] = useState<{ q: string; data: Suggestions } | null>(null);
  const [loading, setLoading] = useState(false);
  const q = query.trim();
  const cached = q.length === 1 ? EMPTY_SUGGESTIONS : suggestionCache.get(q.toLowerCase());
  const data = cached ?? (fetched?.q === q ? fetched.data : EMPTY_SUGGESTIONS);
  useEffect(() => {
    if (!enabled || q.length === 1 || suggestionCache.has(q.toLowerCase())) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search/suggestions?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as Suggestions;
          if (suggestionCache.size > 40) suggestionCache.clear();
          suggestionCache.set(q.toLowerCase(), json);
          setFetched({ q, data: json });
        }
      } catch { /* aborted or offline: keep previous suggestions */ }
      if (!controller.signal.aborted) setLoading(false);
    }, q ? 220 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [q, enabled]);
  return { data, loading };
}

/* Subtle radius + compact heights throughout the header chrome (Boss:
   search bars too round, heights too big). 40px mobile / 44px md+ rows. */
const iconBtnCls =
  "relative grid min-h-10 min-w-10 md:min-h-11 md:min-w-11 shrink-0 place-items-center rounded-md text-foreground transition-colors duration-(--motion-fast) hover:bg-surface active:bg-surface-hover focus-visible:outline-2 focus-visible:outline-ring";
const searchInputCls =
  "h-10 w-full rounded-md border border-border-strong bg-background py-2 pl-9 pr-9 text-base placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30";
const chipCls =
  "inline-flex min-h-10 items-center rounded-md border border-border-strong bg-background px-3 text-[13px] font-medium md:min-h-10 md:text-sm transition-colors duration-(--motion-fast) hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring";
const sectionLabelCls = "px-3 pb-0.5 pt-2.5 text-xs font-bold uppercase tracking-wider text-muted-foreground";

function SuggestionList({ query, data, loading, popularFallback, recent, currencySymbol, onNavigate, onClearRecent }: {
  query: string; data: Suggestions; loading: boolean; popularFallback: string[];
  recent: string[]; currencySymbol: string;
  onNavigate: () => void; onClearRecent: () => void;
}) {
  const q = query.trim();
  const popular = data.popular.length ? data.popular : popularFallback;
  if (!q) {
    return (
      <div className="pb-3">
        {recent.length > 0 && (
          <section aria-label="Recent searches">
            <div className="flex items-center justify-between pr-2">
              <p className={sectionLabelCls}>Recent searches</p>
              <button type="button" onClick={onClearRecent}
                className="flex min-h-10 md:min-h-11 items-center rounded-md px-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
                Clear
              </button>
            </div>
            <ul>
              {recent.map((term) => (
                <li key={term}>
                  <Link href={`/search?q=${encodeURIComponent(term)}`} onClick={onNavigate}
                    className="flex min-h-10 md:min-h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                    <Clock size={16} aria-hidden className="shrink-0 text-muted-foreground" />
                    <span className="min-w-0 break-words">{term}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {popular.length > 0 && (
          <section aria-label="Popular searches">
            <p className={sectionLabelCls}>Popular right now</p>
            <div className="flex flex-wrap gap-2 px-3 pt-1">
              {popular.map((term) => (
                <Link key={term} href={`/search?q=${encodeURIComponent(term)}`} onClick={() => { saveRecentSearch(term); onNavigate(); }}
                  className={chipCls}>{term}</Link>
              ))}
            </div>
          </section>
        )}
        {recent.length === 0 && popular.length === 0 && (
          <p className="px-3 pt-3 text-sm text-muted-foreground">
            Search by product name, category, brand or SKU.
          </p>
        )}
      </div>
    );
  }
  const hasResults = data.products.length > 0 || data.categories.length > 0;
  return (
    <div className="pb-3" aria-live="polite">
      {data.categories.length > 0 && (
        <section aria-label="Matching categories">
          <p className={sectionLabelCls}>Categories</p>
          <ul>
            {data.categories.map((c) => (
              <li key={c.slug}>
                <Link href={`/shop?category=${c.slug}`} onClick={onNavigate}
                  className="flex min-h-10 md:min-h-11 items-center gap-3 rounded-md px-3 py-1.5 text-sm hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                  <LayoutGrid size={16} aria-hidden className="shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 break-words font-medium">{c.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {c.count} {c.count === 1 ? "product" : "products"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.products.length > 0 && (
        <section aria-label="Matching products">
          <p className={sectionLabelCls}>Products</p>
          <ul>
            {data.products.map((p) => (
              <li key={p.slug}>
                <Link href={`/product/${p.slug}`} onClick={onNavigate}
                  className="flex min-h-10 md:min-h-11 items-center gap-3 rounded-md px-3 py-1.5 hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                  {p.image ? (
                    <img src={p.image} alt="" loading="lazy" decoding="async"
                      className="h-11 w-9 shrink-0 rounded-md bg-surface object-cover" />
                  ) : (
                    <span aria-hidden className="grid h-11 w-9 shrink-0 place-items-center rounded-md bg-surface text-muted-foreground">
                      <PackageSearch size={16} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-medium leading-snug">{p.name}</span>
                    {p.category ? <span className="block break-words text-xs text-muted-foreground">{p.category}</span> : null}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-bold tabular-nums">{formatMoney(p.price, currencySymbol)}</span>
                    {p.compareAtPrice && p.compareAtPrice > p.price ? (
                      <span className="block text-xs tabular-nums text-muted-foreground line-through">
                        {formatMoney(p.compareAtPrice, currencySymbol)}
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!hasResults && !loading && (
        <p className="px-3 pt-3 text-sm text-muted-foreground">
          No matches for “{q}” yet — try a shorter word, or see all results below.
        </p>
      )}
      {loading && <p className="px-3 pt-3 text-sm text-muted-foreground">Searching…</p>}
      <Link href={`/search?q=${encodeURIComponent(q)}`} onClick={() => { saveRecentSearch(q); onNavigate(); }}
        className="mt-2 flex min-h-10 md:min-h-11 items-center justify-between gap-3 rounded-md px-3 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
        <span className="min-w-0 break-words">See all results for “{q}”</span>
        <ArrowRight size={16} aria-hidden className="shrink-0" />
      </Link>
    </div>
  );
}

/** One drawer category row + its collapsed subtree. The name link and the
 *  chevron toggle are separate 44px targets; names wrap, never truncate;
 *  indent grows with depth (capped visually so deep trees stay readable). */
function DrawerCategory({ node, depth, activeSlug, expanded, onToggle }: {
  node: CategoryTreeNode; depth: number; activeSlug: string | null;
  expanded: Set<string>; onToggle: (slug: string) => void;
}) {
  const hasChildren = node.children.length > 0;
  const open = expanded.has(node.slug);
  const active = activeSlug === node.slug;
  const indent = `${0.75 + Math.min(depth, 4) * 1}rem`;
  return (
    <li>
      <div className={`flex items-stretch rounded-md ${active ? "bg-surface" : ""}`}>
        <Link href={`/shop?category=${node.slug}`} aria-current={active ? "page" : undefined}
          style={{ paddingLeft: indent }}
          className={`flex min-h-10 min-w-0 flex-1 items-center break-words rounded-md py-1 pr-2 text-sm leading-snug hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring ${
            depth === 0 ? "font-semibold" : ""} ${active ? "font-bold" : ""}`}>
          {node.name}
        </Link>
        {hasChildren && (
          <button type="button" onClick={() => onToggle(node.slug)}
            aria-expanded={open} aria-controls={`drawer-cat-${node.slug}`}
            aria-label={`${open ? "Collapse" : "Expand"} ${node.name} subcategories`}
            className="grid min-h-10 min-w-10 md:min-h-11 md:min-w-11 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            <ChevronDown size={17} aria-hidden
              className={`transition-transform duration-(--motion-base) ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>
      {hasChildren && (
        <div id={`drawer-cat-${node.slug}`} inert={!open} aria-hidden={!open}
          className={`grid transition-[grid-template-rows] duration-(--motion-base) ease-out ${open ? "[grid-template-rows:1fr]" : "[grid-template-rows:0fr]"}`}>
          <div className="min-h-0 overflow-hidden">
            <ul>
              {node.children.map((child) => (
                <DrawerCategory key={child.slug} node={child} depth={depth + 1}
                  activeSlug={activeSlug} expanded={expanded} onToggle={onToggle} />
              ))}
            </ul>
          </div>
        </div>
      )}
    </li>
  );
}

const FALLBACK_PAGES: HeaderPage[] = [
  { slug: "privacy-policy", title: "Privacy policy" },
  { slug: "terms-and-conditions", title: "Terms and conditions" },
  { slug: "shipping-and-delivery", title: "Shipping and delivery" },
  { slug: "returns-and-refunds", title: "Returns, exchange and refunds" },
  { slug: "payment-and-cod", title: "Payment and cash on delivery" },
];

export function Header({ storeName, brand, categories, pages = [], popular = [], currencySymbol, whatsappHref, isAdmin = false }: {
  storeName: string; brand: BrandLogoSettings; categories: HeaderCategory[]; pages?: HeaderPage[];
  popular?: string[]; currencySymbol: string; whatsappHref?: string | null;
  /** Signed-in staff only — shows the Admin dashboard link in the drawer. */
  isAdmin?: boolean;
}) {
  const { count, setDrawerOpen } = useCart();
  const pathname = usePathname();
  const params = useSearchParams();
  const query = params.toString();
  const activeCategory = pathname === "/shop" ? params.get("category") : null;
  const saleActive = pathname === "/shop" && params.get("sale") === "1";
  const newActive = pathname === "/shop" && params.get("sort") === "newest" && !activeCategory;
  const searchQuery = pathname === "/search" ? (params.get("q") ?? "") : "";

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [desktopQuery, setDesktopQuery] = useState(searchQuery);
  const [desktopFocus, setDesktopFocus] = useState(false);
  const [overlayQuery, setOverlayQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const menuRef = useRef<HTMLDivElement>(null);
  const overlayInputRef = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const tree = useMemo(() => buildCategoryTree(categories), [categories]);
  const roots = tree;
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(ancestorSlugs(categories, activeCategory)),
  );
  const toggleExpanded = useCallback((slug: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug); else next.add(slug);
      return next;
    });
  }, []);

  // Soft navigation (incl. query-only changes) closes chrome + re-syncs.
  const [lastPath, setLastPath] = useState(pathname + query);
  if (lastPath !== pathname + query) {
    setLastPath(pathname + query);
    setMenuOpen(false);
    setSearchOpen(false);
    setDesktopFocus(false);
    setDesktopQuery(searchQuery);
    setExpanded(new Set(ancestorSlugs(categories, activeCategory)));
  }

  const desktopSuggestions = useSuggestions(desktopQuery, desktopFocus);
  const overlaySuggestions = useSuggestions(overlayQuery, searchOpen);

  useEffect(() => {
    if (!menuOpen && !searchOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (searchOpen) {
      overlayInputRef.current?.focus();
    } else {
      menuRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (searchOpen) { setSearchOpen(false); searchButtonRef.current?.focus(); }
        if (menuOpen) { setMenuOpen(false); menuButtonRef.current?.focus(); }
      }
      if (e.key === "Tab") {
        // Simple focus trap inside the open dialog.
        const root = searchOpen
          ? overlayInputRef.current?.closest("[role='dialog']")
          : menuRef.current;
        if (!root) return;
        const focusables = [...root.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled]), input:not([disabled])",
        )].filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (!focusables.length) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [menuOpen, searchOpen]);

  const navCls = (active: boolean) =>
    `flex min-h-10 md:min-h-11 shrink-0 items-center break-words rounded-md px-2.5 leading-snug transition-colors duration-(--motion-fast) hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring ${active ? "bg-surface font-bold" : ""}`;
  const drawerLinkCls = (active = false) =>
    `flex min-h-10 items-center gap-3 rounded-md px-3 py-1 text-sm leading-snug hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring ${active ? "bg-surface font-bold" : ""}`;
  const badge = count > 0 ? (
    <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-0.5 text-[10px] font-bold tabular-nums text-accent-foreground">
      {count > 99 ? "99+" : count}
    </span>
  ) : null;
  const pageLinks = pages.length ? pages : FALLBACK_PAGES;

  return (
    <header className="sticky top-0 z-(--z-sticky) border-b border-border bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
      <div className={`${containerWide} flex min-h-[3.25rem] items-center gap-0.5 py-0.5 sm:gap-2 md:min-h-14 md:py-1`}>
        <button ref={menuButtonRef} type="button" aria-label="Open menu" aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)} className={`${iconBtnCls} lg:hidden`} title="Menu">
          <Menu size={19} aria-hidden />
        </button>
        <Link href="/" title={storeName} aria-label={storeName}
          className="flex min-h-10 min-w-0 flex-1 items-center rounded-md focus-visible:outline-2 focus-visible:outline-ring lg:max-w-64 lg:flex-none">
          <BrandLogo storeName={storeName} brand={brand} size="header" />
        </Link>
        <nav className="ml-1 hidden min-w-0 items-center gap-0.5 overflow-x-auto text-sm font-medium [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex" aria-label="Categories">
          {roots.slice(0, 6).map((c, i) => (
            <Link key={c.slug} href={`/shop?category=${c.slug}`}
              aria-current={activeCategory === c.slug ? "page" : undefined}
              className={`${navCls(activeCategory === c.slug)} ${i >= 4 ? "hidden xl:flex" : ""}`}>{c.name}</Link>
          ))}
          {roots.length > 4 && (
            <Link href="/categories" aria-current={pathname === "/categories" ? "page" : undefined}
              className={`${navCls(pathname === "/categories")} ${roots.length <= 6 ? "xl:hidden" : ""}`}>Categories</Link>
          )}
          <Link href="/shop" aria-current={pathname === "/shop" && !activeCategory && !saleActive && !newActive ? "page" : undefined}
            className={navCls(pathname === "/shop" && !activeCategory && !saleActive && !newActive)}>Shop all</Link>
          <Link href="/shop?sale=1" aria-current={saleActive ? "page" : undefined}
            className={`${navCls(saleActive)} font-semibold text-accent`}>Sale</Link>
        </nav>

        {/* Desktop/tablet: compact inline search + suggestions dropdown. */}
        <form method="get" action="/search" role="search"
          onSubmit={() => saveRecentSearch(desktopQuery)}
          onFocus={() => { setDesktopFocus(true); setRecent(readRecentSearches()); }}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDesktopFocus(false); }}
          onKeyDown={(e) => { if (e.key === "Escape") setDesktopFocus(false); }}
          className="relative ml-auto hidden min-w-0 max-w-sm flex-1 md:block lg:ml-3 lg:w-56 lg:flex-none xl:w-72">
          <label htmlFor="header-search" className="sr-only">Search products</label>
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input id="header-search" name="q" type="text" inputMode="search" enterKeyHint="search" autoComplete="off" value={desktopQuery}
            onChange={(e) => setDesktopQuery(e.target.value)}
            placeholder="Search products, brands, SKU" className={searchInputCls} />
          {desktopQuery && (
            <button type="button" aria-label="Clear search" onClick={() => setDesktopQuery("")}
              className="absolute right-0 top-1/2 grid min-h-10 min-w-10 md:min-h-11 md:min-w-11 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              <X size={16} aria-hidden />
            </button>
          )}
          {desktopFocus && (
            <div className="absolute right-0 top-[calc(100%+0.5rem)] z-(--z-dropdown) max-h-[min(70svh,34rem)] w-[min(24rem,90vw)] overflow-y-auto rounded-lg border border-border bg-background px-1 shadow-lg">
              <SuggestionList query={desktopQuery} data={desktopSuggestions.data}
                loading={desktopSuggestions.loading} popularFallback={popular}
                recent={recent} currencySymbol={currencySymbol}
                onNavigate={() => setDesktopFocus(false)}
                onClearRecent={() => { try { localStorage.removeItem(RECENT_SEARCHES_KEY); } catch { /* ignore */ } setRecent([]); }} />
            </div>
          )}
        </form>

        <div className="ml-auto flex items-center md:ml-0">
          <button ref={searchButtonRef} type="button" aria-label="Search" aria-expanded={searchOpen}
            onClick={() => { setOverlayQuery(searchQuery); setRecent(readRecentSearches()); setSearchOpen(true); }}
            className={`${iconBtnCls} md:hidden`} title="Search">
            <Search size={19} aria-hidden />
          </button>
          <Link href="/wishlist" aria-label="Wishlist" title="Wishlist"
            aria-current={pathname === "/wishlist" ? "page" : undefined}
            className={`${iconBtnCls} hidden md:grid ${pathname === "/wishlist" ? "bg-surface" : ""}`}>
            <Heart size={19} aria-hidden />
          </Link>
          <Link href="/account" aria-label="Account" title="Account"
            aria-current={pathname === "/account" ? "page" : undefined}
            className={`${iconBtnCls} hidden md:grid ${pathname === "/account" ? "bg-surface" : ""}`}>
            <User size={19} aria-hidden />
          </Link>
          <span className="hidden md:block"><ThemeToggle /></span>
          <button type="button" data-cart-bag aria-label={`Bag, ${count} item${count === 1 ? "" : "s"}`} title="Bag"
            onClick={() => setDrawerOpen(true)} className={iconBtnCls}>
            <ShoppingBag size={19} aria-hidden />{badge}
          </button>
        </div>
      </div>

      {/* Mobile search overlay: icon in header, full-screen sheet. */}
      {searchOpen && createPortal(
        <div className="fixed inset-0 z-(--z-dialog) flex flex-col bg-background md:hidden"
          role="dialog" aria-modal="true" aria-label="Search">
          <form method="get" action="/search" role="search"
            onSubmit={() => saveRecentSearch(overlayQuery)}
            className="flex shrink-0 items-center gap-1 border-b border-border px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div className="relative min-w-0 flex-1">
              <label htmlFor="search-overlay-input" className="sr-only">Search products</label>
              <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input ref={overlayInputRef} id="search-overlay-input" name="q" type="text" inputMode="search" enterKeyHint="search"
                autoComplete="off" autoFocus value={overlayQuery}
                onChange={(e) => setOverlayQuery(e.target.value)}
                placeholder="Search products"
                className={searchInputCls} />
              {overlayQuery && (
                <button type="button" aria-label="Clear search"
                  onClick={() => { setOverlayQuery(""); overlayInputRef.current?.focus(); }}
                  className="absolute right-0 top-1/2 grid min-h-10 min-w-10 md:min-h-11 md:min-w-11 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
                  <X size={16} aria-hidden />
                </button>
              )}
            </div>
            <button type="button" onClick={() => { setSearchOpen(false); searchButtonRef.current?.focus(); }}
              className="flex min-h-10 md:min-h-11 shrink-0 items-center rounded-md px-2.5 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
              Cancel
            </button>
          </form>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <SuggestionList query={overlayQuery} data={overlaySuggestions.data}
              loading={overlaySuggestions.loading} popularFallback={popular}
              recent={recent} currencySymbol={currencySymbol}
              onNavigate={() => setSearchOpen(false)}
              onClearRecent={() => { try { localStorage.removeItem(RECENT_SEARCHES_KEY); } catch { /* ignore */ } setRecent([]); }} />
          </div>
        </div>, document.body)}

      {/* Mobile drawer: pinned shortcuts, collapsed category accordion,
          then a tidy Pages section. No counts, search box or clutter. */}
      {menuOpen && createPortal(
        <div className="fixed inset-0 z-(--z-drawer) lg:hidden">
          <button type="button" aria-label="Close menu" tabIndex={-1}
            className="animate-fade absolute inset-0 bg-black/55" onClick={() => setMenuOpen(false)} />
          <div ref={menuRef} role="dialog" aria-modal="true" aria-label="Menu"
            className="animate-fade absolute inset-y-0 left-0 flex h-dvh w-[min(88vw,22rem)] max-w-full flex-col overflow-hidden bg-background shadow-lg">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
              <div className="min-w-0 flex-1"><BrandLogo storeName={storeName} brand={brand} size="header" /></div>
              <button type="button" data-autofocus aria-label="Close menu"
                onClick={() => { setMenuOpen(false); menuButtonRef.current?.focus(); }} className={iconBtnCls}>
                <X size={19} aria-hidden />
              </button>
            </div>
            <nav aria-label="Menu" className="min-h-0 flex-1 overflow-y-auto scroll-pb-6 px-2 pb-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="pt-1.5">
                <Link href="/shop" className={`${drawerLinkCls(pathname === "/shop" && !activeCategory && !saleActive && !newActive)} font-semibold`}>
                  <ShoppingBag size={17} aria-hidden className="shrink-0 text-muted-foreground" /> Shop all
                </Link>
                <Link href="/shop?sort=newest" aria-current={newActive ? "page" : undefined}
                  className={`${drawerLinkCls(newActive)} font-semibold`}>
                  <Sparkles size={17} aria-hidden className="shrink-0 text-muted-foreground" /> New in
                </Link>
                <Link href="/shop?sale=1" aria-current={saleActive ? "page" : undefined}
                  className={`${drawerLinkCls(saleActive)} font-semibold text-accent`}>
                  <Tag size={17} aria-hidden className="shrink-0" /> Sale
                </Link>
              </div>

              <div className="mt-1.5 border-t border-border">
                <div className="flex items-center justify-between">
                  <p className={sectionLabelCls}>Categories</p>
                  <Link href="/categories" aria-current={pathname === "/categories" ? "page" : undefined}
                    className="flex min-h-10 md:min-h-11 items-center rounded-md px-2 text-sm font-semibold underline hover:text-brand focus-visible:outline-2 focus-visible:outline-ring">
                    View all
                  </Link>
                </div>
                {roots.length === 0 ? (
                  <p className="px-3 pb-2 text-sm text-muted-foreground">No categories yet.</p>
                ) : (
                  <ul>
                    {roots.map((node) => (
                      <DrawerCategory key={node.slug} node={node} depth={0}
                        activeSlug={activeCategory} expanded={expanded} onToggle={toggleExpanded} />
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-1.5 border-t border-border">
                <p className={sectionLabelCls}>Pages</p>
                {isAdmin && (
                  <Link href="/admin" className={`${drawerLinkCls()} font-semibold`}>
                    <LayoutDashboard size={17} aria-hidden className="shrink-0 text-muted-foreground" /> Admin dashboard
                  </Link>
                )}
                <Link href="/orders" className={drawerLinkCls(pathname.startsWith("/order"))}>
                  <PackageSearch size={17} aria-hidden className="shrink-0 text-muted-foreground" /> Track order
                </Link>
                <Link href="/account" aria-current={pathname === "/account" ? "page" : undefined}
                  className={drawerLinkCls(pathname === "/account")}>
                  <User size={17} aria-hidden className="shrink-0 text-muted-foreground" /> My account
                </Link>
                <Link href="/wishlist" aria-current={pathname === "/wishlist" ? "page" : undefined}
                  className={drawerLinkCls(pathname === "/wishlist")}>
                  <Heart size={17} aria-hidden className="shrink-0 text-muted-foreground" /> Wishlist
                </Link>
                <Link href="/contact" aria-current={pathname === "/contact" ? "page" : undefined}
                  className={drawerLinkCls(pathname === "/contact")}>
                  <Headset size={17} aria-hidden className="shrink-0 text-muted-foreground" /> Contact us
                </Link>
                {whatsappHref && (
                  <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={drawerLinkCls()}>
                    <MessageCircle size={17} aria-hidden className="shrink-0 text-muted-foreground" /> Chat on WhatsApp
                  </a>
                )}
                <ul>
                  {pageLinks.map((p) => {
                    const Icon = /privacy/.test(p.slug) ? ShieldCheck
                      : /shipping|delivery/.test(p.slug) ? Truck
                      : /return|refund|exchange/.test(p.slug) ? RotateCcw
                      : /payment|cod/.test(p.slug) ? Wallet
                      : FileText;
                    return (
                    <li key={p.slug}>
                      <Link href={`/pages/${p.slug}`}
                        aria-current={pathname === `/pages/${p.slug}` ? "page" : undefined}
                        className={drawerLinkCls(pathname === `/pages/${p.slug}`)}>
                        <Icon size={17} aria-hidden className="shrink-0 text-muted-foreground" />
                        <span className="min-w-0 break-words">{p.title}</span>
                      </Link>
                    </li>
                    );
                  })}
                </ul>
              </div>
            </nav>
            {/* Half-width: leaves the other half for a future language
                switcher side-by-side (Boss 2026-12-11). */}
            <div className="flex shrink-0 gap-2 border-t border-border px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              <ThemeToggle variant="segmented" className="w-[calc(50%-0.25rem)] shrink-0" />
            </div>
          </div>
        </div>, document.body)}
    </header>
  );
}
