"use client";
import { useEffect, useRef, useState } from "react";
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
    <section aria-label="Featured" className="relative mt-4 overflow-hidden rounded-2xl">
      <div ref={trackRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {effective.map((slide, i) => (
          <div key={slide.id} className="relative grid min-h-[400px] w-full shrink-0 snap-center place-items-center overflow-hidden text-center sm:min-h-[440px] md:min-h-[62svh]">
            {slide.image ? (
              <>
                <img src={slide.image} alt="" fetchPriority={i === 0 ? "high" : undefined}
                  loading={i === 0 ? undefined : "lazy"} decoding="async"
                  className="absolute inset-0 h-full w-full object-cover" />
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/35 to-black/10" />
              </>
            ) : (
              <div aria-hidden className="absolute inset-0"
                style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--brand) 38%, #000000) 0%, color-mix(in srgb, var(--accent) 52%, #000000) 100%)" }}>
                <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10" />
                <div className="absolute -bottom-24 -left-10 h-72 w-72 rounded-full bg-black/15" />
                <div className="absolute right-[18%] top-[22%] h-16 w-16 rounded-full border-2 border-white/25" />
              </div>
            )}
            <div className="relative z-10 max-w-2xl px-5 py-10 text-white md:py-14">
              {i === 0
                ? <h1 className="text-display font-bold drop-shadow-sm">{slide.title}</h1>
                : <p className="text-display font-bold drop-shadow-sm">{slide.title}</p>}
              {slide.body ? <p className="mx-auto mt-3 max-w-md text-base text-white/90">{slide.body}</p> : null}
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href={slide.link || "/shop"} className={buttonClasses("accent", "px-7")}>Shop now</Link>
                <Link href="/shop?sale=1"
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/60 px-6 text-sm font-semibold text-white backdrop-blur transition-colors duration-(--motion-fast) hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  View sale
                </Link>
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
