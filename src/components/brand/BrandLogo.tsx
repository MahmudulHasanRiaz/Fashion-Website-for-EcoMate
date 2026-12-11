import { resolveLogoDisplay, type BrandLogoSettings } from "@/theme/logo";

/**
 * The one brand lockup used by header, drawer, footer, admin and login.
 * Height-constrained with aspect preserved (object-contain, w-auto) so a
 * wide/tall logo is never squeezed; long names truncate instead of
 * pushing the layout. Dark variants swap via the data-theme `dark:`
 * variant; no dark upload = the light asset shows in both modes.
 */
const SIZES = {
  header: { img: "h-9 max-w-[min(52vw,12rem)] md:h-10 md:max-w-56", icon: "h-9 w-9 md:h-10 md:w-10", text: "text-base md:text-[17px]" },
  footer: { img: "h-9 max-w-56", icon: "h-9 w-9", text: "text-base md:text-lg" },
  admin: { img: "h-9 max-w-44", icon: "h-9 w-9", text: "text-base" },
  login: { img: "h-11 max-w-60", icon: "h-11 w-11", text: "text-xl" },
} as const;

function ThemedImg({ light, dark, alt, className, variant = "auto" }: {
  light: string; dark: string; alt: string; className: string;
  variant?: "auto" | "light" | "dark";
}) {
  if (variant !== "auto") {
    return <img src={variant === "dark" && dark ? dark : light} alt={alt}
      className={`${className} shrink-0 object-contain`} />;
  }
  if (!dark || dark === light) {
    return <img src={light} alt={alt} className={`${className} shrink-0 object-contain`} />;
  }
  return (
    <>
      <img src={light} alt={alt} className={`${className} shrink-0 object-contain dark:hidden`} />
      <img src={dark} alt="" aria-hidden className={`${className} hidden shrink-0 object-contain dark:block`} />
    </>
  );
}

export function BrandLogo({ storeName, brand, size = "header", className = "", variant = "auto" }: {
  storeName: string;
  brand: BrandLogoSettings;
  size?: keyof typeof SIZES;
  className?: string;
  /** Force a variant (admin preview strips); default follows the theme. */
  variant?: "auto" | "light" | "dark";
}) {
  const s = SIZES[size];
  const mode = resolveLogoDisplay(brand);
  if (mode === "logo") {
    return (
      <span className={`flex min-w-0 items-center ${className}`}>
        <ThemedImg light={brand.logo} dark={brand.logoDark} alt={storeName} variant={variant}
          className={`${s.img} w-auto object-left`} />
      </span>
    );
  }
  if (mode === "icon-name") {
    return (
      <span className={`flex min-w-0 items-center gap-2 ${className}`}>
        <ThemedImg light={brand.favicon} dark={brand.faviconDark} alt="" className={s.icon} variant={variant} />
        <span className={`min-w-0 truncate font-bold leading-tight tracking-tight ${s.text}`}>{storeName}</span>
      </span>
    );
  }
  return (
    <span className={`block min-w-0 truncate font-bold leading-tight tracking-tight ${s.text} ${className}`}>
      {storeName}
    </span>
  );
}

/** Square mark only (collapsed admin sidebar): icon asset, else initial. */
export function BrandIcon({ storeName, brand, className = "h-9 w-9" }: {
  storeName: string;
  brand: BrandLogoSettings;
  className?: string;
}) {
  if (brand.favicon) {
    return <ThemedImg light={brand.favicon} dark={brand.faviconDark} alt={storeName} className={className} />;
  }
  return (
    <span aria-label={storeName} title={storeName}
      className={`grid shrink-0 place-items-center rounded-md bg-surface font-bold ${className}`}>
      {(storeName.trim()[0] ?? "S").toUpperCase()}
    </span>
  );
}
