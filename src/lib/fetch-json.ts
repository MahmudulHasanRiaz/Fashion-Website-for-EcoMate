/** fetch + JSON that never throws on network failure or a non-JSON body,
 *  so form busy states can always be reset in a finally block. */
export type FetchJsonResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string };

export const NETWORK_ERROR = "Network problem. Check your connection and try again.";

export async function fetchJson<T = Record<string, unknown>>(
  url: string,
  init?: RequestInit,
): Promise<FetchJsonResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    return { ok: false, status: 0, error: NETWORK_ERROR };
  }
  let data: T | null = null;
  try {
    data = (await res.json()) as T;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : "Something went wrong. Please try again.";
    return { ok: false, status: res.status, error: message };
  }
  return { ok: true, status: res.status, data: (data ?? {}) as T };
}
