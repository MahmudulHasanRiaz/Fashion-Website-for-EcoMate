"use client";
import { useEffect, useRef, useState } from "react";
import { srcSetFor } from "@/lib/image";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/classes";

export interface HeroSlide { id: string; title: string; body: string | null; image: string | null; link: string | null }

/**
 * Hero: real admin/demo imagery when set; otherwise a designed gradient
 * panel (brand → accent) with headline + CTA — never an empty grey box.
 * Multiple hero blocks become a swipeable carousel with dots.
 */
export function HeroCarousel({ slides, storeName, fallbackImages }: {
  slides: HeroSlide[]; storeName: string; fallbackImages: string[];
}) {
  const [index, setIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const effective: HeroSlide[] = slides.length ? slides : [{
    id: "fallback", title: "Wear it your way",
    body: `Fresh fashion at ${storeName}. Cash on delivery, easy size exchange.`,
    image: fallbackImages[0] ?? null, link: "/shop",
  }];
  useEffect(() => {
    if (effective.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      setIndex((i) => {
        const next = (i + 1) % effective.length;
        trackRef.current?.scrollTo({ left: next * trackRef.current.clientWidth, behavior: "smooth" });
        return next;
      });
    }, 6000);
    return () => clearInterval(t);
  }, [effective.length]);

  return (
    <section aria-label="Featured" className="relative -mx-4 overflow-hidden sm:mx-0 sm:mt-4 sm:rounded-lg">
      <div ref={trackRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {effective.map((slide, i) => (
          <div key={slide.id} className="relative grid min-h-[320px] w-full shrink-0 snap-center place-items-center overflow-hidden text-center sm:min-h-[380px] md:min-h-[min(56svh,34rem)]">
            {slide.image ? (
              <>
                <img src={slide.image} srcSet={srcSetFor(slide.image, [640, 828, 1080, 1280])} sizes="100vw" alt="" fetchPriority={i === 0 ? "high" : undefined}
                  loading={i === 0 ? undefined : "lazy"} decoding="async"
                  className="absolute inset-0 h-full w-full object-cover" />
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/35 to-black/10" />
              </>
            ) : (
              <div aria-hidden className="absolute inset-0"
                style={{ background: "linear-gradient(135deg, #26262b 0%, color-mix(in srgb, var(--accent) 34%, #17171b) 100%)" }}>
              </div>
            )}
            <div className={`relative z-10 max-w-2xl px-5 py-8 text-white md:py-12 ${effective.length > 1 ? "pb-16 md:pb-16" : ""}`}>
              {i === 0
                ? <h1 className="text-display line-clamp-3 text-balance font-bold drop-shadow-sm">{slide.title}</h1>
                : <p className="text-display line-clamp-3 text-balance font-bold drop-shadow-sm">{slide.title}</p>}
              {slide.body ? <p className="mx-auto mt-3 line-clamp-3 max-w-md text-base text-white/90">{slide.body}</p> : null}
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href={slide.link || "/shop"} className={buttonClasses("accent")}>Shop now</Link>
              </div>
            </div>
          </div>
        ))}
      </div>
      {effective.length > 1 && (
        <div className="absolute inset-x-0 bottom-4 z-10 flex justify-center gap-1">
          {effective.map((s, i) => (
            <button key={s.id} aria-label={`Slide ${i + 1}`} aria-current={i === index ? "true" : undefined}
              onClick={() => trackRef.current?.scrollTo({ left: i * (trackRef.current?.clientWidth ?? 0), behavior: "smooth" })}
              className="grid min-h-11 min-w-11 place-items-center">
              <span aria-hidden className={`h-2 rounded-full transition-all duration-(--motion-base) ${i === index ? "w-7 bg-white" : "w-2 bg-white/50"}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
