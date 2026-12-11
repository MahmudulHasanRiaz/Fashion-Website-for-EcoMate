/**
 * Setup hard lock (Boss 2026-12-11): NO setup token. Once an owner
 * (admin/super-admin) exists, setup is permanently closed to everyone —
 * including a session logged in as the owner (setup creates a NEW owner
 * account, so an owner-session exception would let a stolen session mint
 * another owner). Additional owners are created from Admin → Users.
 *
 * Race safety: the whole claim runs under a MySQL named lock
 * (GET_LOCK, dedicated connection), so concurrent setup POSTs across
 * processes serialize and exactly one wins; the loser re-checks inside
 * the lock, sees the owner, and is refused. The lock is released by
 * closing the connection, so a crashed attempt never bricks setup.
 */
export interface SetupAccessInput {
  /** Id of an existing owner row, or null when setup has never completed. */
  ownerId: string | null;
  /** Session user id + role, when logged in. */
  sessionUserId?: string | null;
  sessionRole?: string | null;
}
export type SetupAccess =
  | { allowed: true; reason: "first-setup" }
  | { allowed: false; reason: "setup-closed" };

export function decideSetupAccess(input: SetupAccessInput): SetupAccess {
  if (!input.ownerId) return { allowed: true, reason: "first-setup" };
  return { allowed: false, reason: "setup-closed" };
}

export interface SetupLockAdapter {
  /** Atomically claim the setup lock. Resolves false when another
   *  attempt already holds it (that attempt wins). */
  acquire(): Promise<boolean>;
  release(): Promise<void>;
}

/**
 * Run `fn` as the single setup claimant. Returns { claimed: false }
 * without running `fn` when a concurrent attempt holds the claim.
 * The lock is always released, including on error.
 */
export async function withSetupClaim<T>(
  adapter: SetupLockAdapter,
  fn: () => Promise<T>,
): Promise<{ claimed: true; value: T } | { claimed: false }> {
  const acquired = await adapter.acquire();
  if (!acquired) return { claimed: false };
  try {
    return { claimed: true, value: await fn() };
  } finally {
    await adapter.release().catch(() => {});
  }
}

/** In-process adapter (tests + single-process fallback semantics). */
export function createMemorySetupLock(): SetupLockAdapter {
  let held = false;
  return {
    async acquire() {
      if (held) return false;
      held = true;
      return true;
    },
    async release() { held = false; },
  };
}

const LOCK_NAME = "fashion_store_setup_claim";

/** MySQL/MariaDB named-lock adapter on a dedicated connection. */
export async function createMysqlSetupLock(): Promise<SetupLockAdapter> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Database is not configured");
  const mysql = (await import("mysql2/promise")).default;
  const connection = await mysql.createConnection({ uri: url, timezone: "Z" });
  let acquired = false;
  return {
    async acquire() {
      // Timeout 0: exactly one concurrent claimant wins, others refuse fast.
      const [rows] = await connection.query("SELECT GET_LOCK(?, 0) AS locked", [LOCK_NAME]);
      acquired = Number((rows as { locked: number }[])[0]?.locked) === 1;
      if (!acquired) await connection.end().catch(() => {});
      return acquired;
    },
    async release() {
      try {
        if (acquired) await connection.query("SELECT RELEASE_LOCK(?)", [LOCK_NAME]);
      } finally {
        await connection.end().catch(() => {});
      }
    },
  };
}
