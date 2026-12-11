import { searchSuggestions } from "@/server/catalog/queries";

export const dynamic = "force-dynamic";

/** Header search suggestions: GET /api/search/suggestions?q=…
 *  Empty q returns popular terms; otherwise products + categories. */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 80);
  const data = await searchSuggestions(q);
  return Response.json(data, {
    headers: { "Cache-Control": "private, max-age=30" },
  });
}
