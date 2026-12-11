import { requireStaffPage } from "@/server/auth/session";
import { inArray } from "drizzle-orm";
import { getDb } from "@/server/db";
import { session, user } from "@/server/db/schema";
import { createStaff, revokeSessions, updateStaff } from "@/server/admin/actions";
import { requireStaff } from "@/server/auth/session";
import { Card, ConfirmButton, Field, PageHeader, SavedBanner, inputCls, SubmitButton } from "@/components/admin/ui";
import { TwoFactorPanel } from "@/components/admin/TwoFactorPanel";
export const dynamic = "force-dynamic";
export const metadata = { title: "Users" };
export default async function UsersPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireStaffPage("owner");
  const { saved } = await searchParams; const db = getDb();
  const [staff, me] = await Promise.all([
    db.select().from(user).where(inArray(user.role, ["owner", "manager", "staff"])),
    requireStaff(),
  ]);
  const sessions = await db.select().from(session);
  const sessionCount = new Map<string, number>();
  for (const s of sessions) sessionCount.set(s.userId, (sessionCount.get(s.userId) ?? 0) + 1);
  return <div><PageHeader title="Users & security" /><SavedBanner saved={saved} />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Staff">
        <div className="grid gap-3">
          {staff.map((u) => <div key={u.id} className="border-b border-border pb-3">
            <p className="text-sm"><span className="font-semibold">{u.name}</span> · {u.email}
              <span className="block text-xs text-muted-foreground capitalize">{u.role} · {sessionCount.get(u.id) ?? 0} sessions · 2FA {u.twoFactorEnabled ? "on" : "off"}</span></p>
            <div className="mt-2 flex flex-wrap gap-2">
              <form action={updateStaff} className="flex gap-2">
                <input type="hidden" name="id" value={u.id} />
                <select name="role" defaultValue={u.role} className={`${inputCls} max-w-32`}>
                  <option value="owner">Owner</option><option value="manager">Manager</option><option value="staff">Staff</option>
                </select>
                <SubmitButton admin variant="outline">Set role</SubmitButton>
              </form>
              <form action={revokeSessions}><input type="hidden" name="id" value={u.id} /><SubmitButton admin variant="outline">Revoke sessions</SubmitButton></form>
              {u.id !== me?.id && <form action={updateStaff}><input type="hidden" name="id" value={u.id} />
                <input type="hidden" name="action" value="deactivate" />
                <ConfirmButton label="Deactivate" confirmLabel="Confirm deactivate" /></form>}
            </div></div>)}
          <form action={createStaff} className="grid gap-3 border-t border-border pt-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name"><input autoComplete="name" name="name" required className={inputCls} /></Field>
              <Field label="Email"><input autoComplete="email" name="email" type="email" required className={inputCls} /></Field>
              <Field label="Temporary password"><input autoComplete="current-password" name="password" type="password" required minLength={8} className={inputCls} /></Field>
              <Field label="Role"><select name="role" className={inputCls}>
                <option value="staff">Staff</option><option value="manager">Manager</option><option value="owner">Owner</option></select></Field>
            </div>
            <SubmitButton admin>Create staff</SubmitButton>
          </form>
        </div>
      </Card>
      <Card title="My security">
        <TwoFactorPanel enabled={Boolean((me as { twoFactorEnabled?: boolean } | null)?.twoFactorEnabled)} />
        <form action={revokeSessions} className="mt-4">
          <SubmitButton admin variant="outline">Revoke all my sessions</SubmitButton>
        </form>
        <p className="mt-3 text-xs text-muted-foreground">Change your password from the account page after signing in, or ask an Owner to reset it.</p>
      </Card>
    </div></div>;
}
