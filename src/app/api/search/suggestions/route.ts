import { searchSuggestions } from "@/server/catalog/queries";
import { clientIp, rateLimit, tooManyRequests } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

/** Header search suggestions: GET /api/search/suggestions?q=…
 *  Empty q returns popular terms; otherwise products + categories.
 *  Light per-IP rate limit: typeahead is chatty by design, but a script
 *  must not turn it into an unbounded catalogue scan. */
export async function GET(req: Request) {
  if (!rateLimit("search-suggestions", clientIp(req), 90, 60_000)) {
    return tooManyRequests();
  }
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 80);
  const data = await searchSuggestions(q);
  return Response.json(data, {
    headers: { "Cache-Control": "private, max-age=30" },
  });
}
