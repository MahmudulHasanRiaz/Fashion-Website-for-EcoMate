/** Pixel init scripts — storefront layout only (never admin/login/setup).
 *  IDs are validated to a safe charset before interpolation.
 *  Consent decision (Bangladesh): no prior-consent banner is required;
 *  pixels run with consent-mode defaults (GA4 ad_user_data and
 *  ad_personalization denied), the privacy policy discloses the tools,
 *  and shoppers can block cookies in their browser or contact the store
 *  to opt out. Revisit if BD data-protection law changes. */
const SAFE_ID = /^[A-Za-z0-9-]+$/;
export function TrackingPixels({ metaPixelId, tiktokPixelId, ga4Id }: {
  metaPixelId?: string; tiktokPixelId?: string; ga4Id?: string;
}) {
  const meta = metaPixelId && SAFE_ID.test(metaPixelId) ? metaPixelId : null;
  const tiktok = tiktokPixelId && SAFE_ID.test(tiktokPixelId) ? tiktokPixelId : null;
  const ga4 = ga4Id && SAFE_ID.test(ga4Id) ? ga4Id : null;
  if (!meta && !tiktok && !ga4) return null;
  return (
    <>
      {/* Scrub credential params (order-access token/phone) from the URL
          BEFORE any pixel init reads location.href for its PageView. */}
      <script dangerouslySetInnerHTML={{ __html: `try{var u=new URL(location.href),c=false;['t','phone','token','accessToken','access_token'].forEach(function(p){if(u.searchParams.has(p)){u.searchParams.delete(p);c=true}});if(c)history.replaceState(null,'',u.pathname+u.search+u.hash)}catch(e){}` }} />
      {meta && <script dangerouslySetInnerHTML={{ __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('consent','grant');fbq('init','${meta}');fbq('track','PageView');` }} />}
      {ga4 && <script async src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`} />}
      {ga4 && <script dangerouslySetInnerHTML={{ __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('consent','default',{analytics_storage:'granted',ad_storage:'granted',ad_user_data:'denied',ad_personalization:'denied'});gtag('js',new Date());gtag('config','${ga4}');` }} />}
      {tiktok && <script dangerouslySetInnerHTML={{ __html: `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${tiktok}');ttq.page();}(window,document,'ttq');` }} />}
    </>
  );
}
