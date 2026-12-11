"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Pause, Play } from "lucide-react";
import { srcSetFor } from "@/lib/image";
import { buttonClasses } from "@/components/ui/classes";

export interface HeroSlide { id: string; title: string; body: string | null; image: string | null; link: string | null }

/** Headline size follows length so long headlines wrap gracefully at a
 *  smaller size instead of truncating or overflowing. Pure. */
export function heroTitleClass(title: string): string {
  const len = title.trim().length;
  if (len <= 30) return "text-display";
  if (len <= 60) return "text-[clamp(1.75rem,5vw,2.75rem)] leading-[1.15]";
  return "text-[clamp(1.5rem,4.5vw,2.25rem)] leading-[1.2]";
}

/** Admin-editable hero copy (Admin → Content → Site copy). */
export interface HeroContent {
  fallbackTitle: string; fallbackBody: string;
  ctaShopNow: string; ctaSale: string; ctaCollection: string; ctaCategories: string;
}
export const DEFAULT_HERO_CONTENT: HeroContent = {
  fallbackTitle: "Wear it your way",
  fallbackBody: "Fresh fashion at {store}. Cash on delivery, easy size exchange.",
  ctaShopNow: "Shop now", ctaSale: "Shop sale",
  ctaCollection: "Shop the collection", ctaCategories: "Browse categories",
};

/** CTA label follows the destination instead of generic "Shop now". Pure. */
export function heroCtaLabel(link: string | null, labels: HeroContent = DEFAULT_HERO_CONTENT): string {
  if (!link) return labels.ctaShopNow;
  if (/[?&]sale=1\b/.test(link)) return labels.ctaSale;
  if (/[?&]category=/.test(link)) return labels.ctaCollection;
  if (/[?&]tag=/.test(link)) return labels.ctaCollection;
  if (link.startsWith("/categories")) return labels.ctaCategories;
  return labels.ctaShopNow;
}

/**
 * Bundled demo placeholders (/demo/*.svg) are product-card art, never hero
 * art: older copies baked the product name into the SVG, which showed
 * through behind the headline/subtitle. Treat them as "no image" so the
 * gradient panel renders instead — in every state (fresh seed, existing
 * DB pointing at a demo file, stale service-worker cache). Real merchant
 * uploads/URLs are untouched. Pure.
 */
export function heroImageSrc(image: string | null | undefined): string | null {
  if (!image) return null;
  let path = image.trim();
  try { path = new URL(path, "https://store.invalid").pathname; } catch { /* keep raw */ }
  return path.startsWith("/demo/") ? null : image;
}

/**
 * Hero, dynamic by design:
 * - Real admin imagery when set (landscape or portrait, light or dark):
 *   centre-cropped cover + a strong bottom/left scrim keeps white text
 *   readable on any photo.
 * - No image: a designed brand gradient panel — never a borrowed product
 *   photo and never placeholder/product-name text behind the headline.
 * - Headline/subtitle wrap in full (no truncation); type shrinks as
 *   length grows and the panel grows with the content.
 * - Multiple slides: swipeable, dots (counter past 7), autoplay that
 *   pauses on hover/focus/touch and via an explicit pause button.
 */
export function HeroCarousel({ slides, storeName, content = DEFAULT_HERO_CONTENT }: {
  slides: HeroSlide[]; storeName: string; content?: HeroContent;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const visible = slides.filter((sl) => sl.title.trim() || (sl.body ?? "").trim());
  const effective: HeroSlide[] = visible.length ? visible : content.fallbackTitle.trim() ? [{
    id: "fallback", title: content.fallbackTitle,
    body: content.fallbackBody.replaceAll("{store}", storeName) || null,
    image: null, link: "/shop",
  }] : [];
  const goTo = (i: number) => {
    trackRef.current?.scrollTo({ left: i * trackRef.current.clientWidth, behavior: "smooth" });
    setIndex(i);
  };
  useEffect(() => {
    if (effective.length < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      setIndex((i) => {
        const next = (i + 1) % effective.length;
        trackRef.current?.scrollTo({ left: next * trackRef.current.clientWidth, behavior: "smooth" });
        return next;
      });
    }, 6000);
    return () => clearInterval(t);
  }, [effective.length, paused]);

  // No slides and the merchant emptied the fallback headline: no hero.
  if (effective.length === 0) return null;
  return (
    <section aria-label="Featured" aria-roledescription="carousel"
      className="relative -mx-4 overflow-hidden sm:mx-0 sm:mt-4 sm:rounded-lg"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}>
      <div ref={trackRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {effective.map((slide, i) => (
          <div key={slide.id} role="group" aria-roledescription="slide"
            aria-label={`${i + 1} of ${effective.length}`}
            className="relative flex min-h-[21rem] w-full shrink-0 snap-center items-end overflow-hidden sm:min-h-[26rem] md:min-h-[min(58svh,36rem)]">
            {heroImageSrc(slide.image) ? (
              <>
                <img src={heroImageSrc(slide.image)!} srcSet={srcSetFor(heroImageSrc(slide.image)!, [640, 828, 1080, 1280, 1600])}
                  sizes="(max-width: 640px) 100vw, 1280px" alt=""
                  fetchPriority={i === 0 ? "high" : undefined}
                  loading={i === 0 ? undefined : "lazy"} decoding="async"
                  className="absolute inset-0 h-full w-full object-cover object-center" />
                {/* Scrim: readable on light and dark imagery alike. */}
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/15" />
                <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/15 to-transparent" />
              </>
            ) : (
              <div aria-hidden className="absolute inset-0"
                style={{
                  background:
                    "radial-gradient(120% 90% at 85% 10%, color-mix(in srgb, var(--accent) 45%, transparent) 0%, transparent 55%), " +
                    "linear-gradient(135deg, #26262b 0%, color-mix(in srgb, var(--accent) 30%, #17171b) 100%)",
                }} />
            )}
            <div className={`relative z-10 w-full max-w-2xl px-5 py-8 text-white sm:px-8 md:py-12 ${effective.length > 1 ? "pb-16 md:pb-16" : ""}`}>
              {i === 0
                ? <h1 className={`${heroTitleClass(slide.title)} text-balance break-words font-bold drop-shadow-sm`}>{slide.title}</h1>
                : <p className={`${heroTitleClass(slide.title)} text-balance break-words font-bold drop-shadow-sm`}>{slide.title}</p>}
              {slide.body ? (
                <p className="mt-3 max-w-md break-words text-base leading-relaxed text-white/90">{slide.body}</p>
              ) : null}
              <div className="mt-6 flex flex-wrap gap-3">
                {heroCtaLabel(slide.link, content) ? (
                  <Link href={slide.link || "/shop"} className={buttonClasses("accent")}>
                    {heroCtaLabel(slide.link, content)}
                  </Link>
                ) : null}
                {slide.link && slide.link !== "/categories" && content.ctaCategories && (
                  <Link href="/categories"
                    className="inline-flex h-11 items-center justify-center rounded-md border border-white/50 px-5 text-sm font-semibold text-white transition-colors duration-(--motion-fast) hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">
                    {content.ctaCategories}
                  </Link>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      {effective.length > 1 && (
        <div className="absolute bottom-2 right-3 z-10 flex items-center">
          {effective.length <= 7 ? (
            effective.map((s, i) => (
              <button key={s.id} type="button" aria-label={`Slide ${i + 1}`}
                aria-current={i === index ? "true" : undefined} onClick={() => goTo(i)}
                className="grid min-h-11 min-w-8 place-items-center rounded-md focus-visible:outline-2 focus-visible:outline-white">
                <span aria-hidden className={`h-1.5 rounded-full transition-all duration-(--motion-base) ${i === index ? "w-6 bg-white" : "w-1.5 bg-white/50"}`} />
              </button>
            ))
          ) : (
            <span className="px-2 text-xs font-semibold tabular-nums text-white/90">
              {index + 1} / {effective.length}
            </span>
          )}
          <button type="button" onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play slideshow" : "Pause slideshow"}
            className="grid min-h-11 min-w-11 place-items-center rounded-md text-white/90 transition-colors duration-(--motion-fast) hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">
            {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
          </button>
        </div>
      )}
    </section>
  );
}
