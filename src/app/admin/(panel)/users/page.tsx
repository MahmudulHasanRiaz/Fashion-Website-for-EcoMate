import { requireStaffPage } from "@/server/auth/session";
import { and, asc, count, eq, inArray, like, or, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { session, user } from "@/server/db/schema";
import { createStaff, revokeSessions, saveSecuritySettings, updateStaff } from "@/server/admin/actions";
import { StepUpField } from "@/components/admin/step-up-field";
import { loadRawSetting } from "@/server/settings/load";
import { requireStaff } from "@/server/auth/session";
import { ADMIN_PER_PAGE, clampPage, parsePage } from "@/lib/admin-list";
import { AdminAlert, AdminEmptyState, Badge, Card, ConfirmButton, Field, PageHeader, SavedBanner, checkboxCls, filterBarCls, inputCls, selectCls, SubmitButton } from "@/components/admin/ui";
import { ClearFilters, Pagination, ResultsSummary } from "@/components/admin/list-ui";
import { TwoFactorPanel } from "@/components/admin/TwoFactorPanel";
import { escapeLikePattern } from "@/lib/validate";
export const dynamic = "force-dynamic";
export const metadata = { title: "Users" };
export default async function UsersPage({ searchParams }: {
  searchParams: Promise<{ q?: string; role?: string; page?: string; saved?: string; error?: string }>;
}) {
  await requireStaffPage("owner");
  const sp = await searchParams;
  const { q = "", role = "", saved, error } = sp;
  const db = getDb();
  const conds = [
    inArray(user.role, ["owner", "manager", "staff"]),
    q ? or(like(user.name, `%${escapeLikePattern(q)}%`), like(user.email, `%${escapeLikePattern(q)}%`)) : undefined,
    role ? eq(user.role, role) : undefined,
  ].filter(Boolean);
  const where = and(...conds);
  const security = await loadRawSetting<{ requireOwner2fa?: boolean }>("security").catch(() => null);
  const [totalRows, me] = await Promise.all([
    db.select({ c: count() }).from(user).where(where),
    requireStaff(),
  ]);
  const total = totalRows[0]?.c ?? 0;
  const page = clampPage(parsePage(sp.page), total);
  const staff = await db.select().from(user).where(where).orderBy(asc(user.name))
    .limit(ADMIN_PER_PAGE).offset((page - 1) * ADMIN_PER_PAGE);
  const sessionCounts = staff.length ? await db
    .select({ userId: session.userId, c: sql<number>`count(*)` })
    .from(session).where(inArray(session.userId, staff.map((u) => u.id))).groupBy(session.userId) : [];
  const sessionCount = new Map(sessionCounts.map((s) => [s.userId, Number(s.c)]));
  const filtersActive = Boolean(q || role);
  return (
    <div>
      <PageHeader title="Users & security" /><SavedBanner saved={saved} />
      {error && (
        <AdminAlert tone="danger">
          {error === "last-owner"
            ? "The last Owner cannot be demoted or deactivated — promote another Owner first."
            : "That role change was not valid."}
        </AdminAlert>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Staff">
          <form className={filterBarCls} role="search">
            <Field label="Search" className="min-w-40 flex-1">
              <input autoComplete="off" name="q" defaultValue={q} placeholder="Name or email" className={inputCls} />
            </Field>
            <SubmitButton admin variant="outline">Filter</SubmitButton>
            <Field label="Role" className="min-w-0 flex-1 sm:flex-none sm:w-36">
              <select name="role" defaultValue={role} className={selectCls}>
                <option value="">All roles</option><option value="owner">Owner</option>
                <option value="manager">Manager</option><option value="staff">Staff</option>
              </select>
            </Field>
          </form>
          <div className="mb-2 flex items-center justify-between gap-2">
            <ResultsSummary page={page} total={total} noun="staff users" />
            <ClearFilters href="/admin/users" active={filtersActive} />
          </div>
          {staff.length === 0 ? (
            <AdminEmptyState title="No staff match" body="Try a different search or clear the filters."
              actionHref="/admin/users" actionLabel="Clear filters" />
          ) : (
            <div className="grid gap-2">
              {staff.map((u) => (
                <div key={u.id} className="rounded-lg border border-border bg-background p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 text-sm">
                      <span className="block truncate font-semibold" title={u.name}>{u.name}</span>
                      <span className="block truncate text-xs text-muted-foreground" title={u.email}>{u.email}</span>
                    </p>
                    <Badge tone={u.role === "owner" ? "accent" : "neutral"}>{u.role}</Badge>
                    <Badge tone={u.twoFactorEnabled ? "success" : "neutral"}>2FA {u.twoFactorEnabled ? "on" : "off"}</Badge>
                    <span className="text-xs text-muted-foreground tabular-nums">{sessionCount.get(u.id) ?? 0} sessions</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <form action={updateStaff} className="flex flex-wrap gap-2">
                      <input type="hidden" name="id" value={u.id} />
                      <label className="sr-only" htmlFor={`role-${u.id}`}>Role for {u.name}</label>
                      <span className="w-32 shrink-0">
                        <select id={`role-${u.id}`} name="role" defaultValue={u.role} className={selectCls}>
                        <option value="owner">Owner</option><option value="manager">Manager</option><option value="staff">Staff</option>
                        </select>
                      </span>
                      <ConfirmButton label="Set role" confirmLabel="Confirm role change"
                        title={`Change ${u.name}'s role?`}
                        body="Their admin access changes immediately on their next page load." />
                    </form>
                    <form action={revokeSessions}>
                      <input type="hidden" name="id" value={u.id} />
                      <ConfirmButton label="Revoke sessions" confirmLabel="Confirm revoke"
                        title={`Sign ${u.name} out everywhere?`}
                        body="All their signed-in sessions end. They can sign in again with their password." />
                    </form>
                    {u.id !== me?.id && (
                      <form action={updateStaff}>
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="action" value="deactivate" />
                        <ConfirmButton label="Deactivate" confirmLabel="Confirm deactivate" variant="danger"
                          title={`Deactivate ${u.name}?`}
                          body="They lose staff access and are signed out. Their account becomes a customer account." />
                      </form>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          <Pagination basePath="/admin/users" params={{ q, role }} page={page} total={total} label="Staff pages" />
          <form action={createStaff} className="mt-4 grid gap-3 border-t border-border pt-4">
            <h3 className="text-sm font-bold">Add staff member</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" required><input autoComplete="name" name="name" required className={inputCls} /></Field>
              <Field label="Email" required><input autoComplete="email" name="email" type="email" required className={inputCls} /></Field>
              <Field label="Temporary password" required hint="Share it securely; they should change it after first sign-in.">
                <input autoComplete="new-password" name="password" type="password" required minLength={10} className={inputCls} />
              </Field>
              <Field label="Role"><select name="role" className={selectCls}>
                <option value="staff">Staff</option><option value="manager">Manager</option><option value="owner">Owner</option></select></Field>
            </div>
            <StepUpField />
            <div><SubmitButton admin>Create staff</SubmitButton></div>
          </form>
        </Card>
        <Card title="My security">
          {!(me as { twoFactorEnabled?: boolean } | null)?.twoFactorEnabled && (
            <AdminAlert tone="warning" className="mb-3">
              Owner account without two-factor authentication: enable 2FA below.
              A stolen password alone should never control payments and secrets.
            </AdminAlert>
          )}
          <TwoFactorPanel enabled={Boolean((me as { twoFactorEnabled?: boolean } | null)?.twoFactorEnabled)} />
          <form action={saveSecuritySettings} className="mt-4 grid gap-3 border-t border-border pt-4">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="requireOwner2fa" defaultChecked={Boolean(security?.requireOwner2fa)} className={checkboxCls} />
              Require 2FA for Owner sensitive actions (secret reveal, key regeneration, staff creation, storage/SMTP changes)
            </label>
            <StepUpField />
            <div><SubmitButton admin variant="outline">Save security policy</SubmitButton></div>
          </form>
          <form action={revokeSessions} className="mt-4 border-t border-border pt-4">
            <ConfirmButton label="Revoke all my sessions" confirmLabel="Confirm revoke"
              title="Sign yourself out everywhere?"
              body="All your sessions end, including this one. Sign in again with your password." />
          </form>
          <p className="mt-3 text-xs text-muted-foreground">Change your password from the account page after signing in, or ask an Owner to reset it.</p>
        </Card>
      </div>
    </div>
  );
}
