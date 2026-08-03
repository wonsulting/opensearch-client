import Avatar from "@/components/Avatar";
import CopyButton from "@/components/CopyButton";
import ActionButton from "@/components/ActionButton";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getBaseUrl } from "@/lib/url";
import { fullName } from "@/lib/format";
import { sheetCsvUrl } from "@/lib/sheet";
import {
  createInvite,
  revokeInvite,
  removeMember,
  reinstateMember,
  setRole,
  syncFromSheet,
} from "./actions";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; synced?: string; syncError?: string }>;
}) {
  const admin = await requireAdmin();
  const { error, synced, syncError } = await searchParams;
  const baseUrl = await getBaseUrl();
  const hiringNowCount = await prisma.post.count({
    where: { channel: { key: "hiring-now" }, source: "sheet" },
  });

  const [pendingInvites, members] = await Promise.all([
    prisma.invite.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "desc" } }),
    prisma.user.findMany({ orderBy: [{ status: "asc" }, { createdAt: "asc" }] }),
  ]);

  const activeCount = members.filter((m) => m.status === "ACTIVE").length;

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <header className="border-b border-navy-100 bg-white px-6 py-4">
        <h1 className="text-lg font-bold text-navy-900">Manage community</h1>
        <p className="mt-0.5 text-sm text-navy-500">
          Invite members by email, review the roster, and keep the community trusted.
        </p>
      </header>

      <div className="mx-auto max-w-4xl space-y-8 px-6 py-6">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Job feed sync */}
        <section className="rounded-xl border border-navy-100 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-wide text-navy-500">
            Hiring Now — spreadsheet sync
          </h2>
          <p className="mt-1 text-sm text-navy-500">
            Pulls roles from the Google Sheet into <span className="font-medium">Active Job Postings
            — Hiring Now</span>. Any row where <span className="font-medium">Column J (&quot;Positive
            response?&quot;)</span> is <span className="font-medium">Yes</span> is posted; rows that
            later leave &quot;Yes&quot; are kept and flagged <span className="font-medium">Job is
            filled! 🎉</span>. Currently <span className="font-medium">{hiringNowCount}</span> roles
            were imported from the sheet.
          </p>

          {synced && (
            <div className="mt-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
              ✅ {synced}
            </div>
          )}
          {syncError && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {syncError}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <form action={syncFromSheet}>
              <ActionButton
                pendingLabel="Syncing…"
                className="rounded-lg bg-navy-900 px-5 py-2.5 text-sm font-bold text-green-300 transition hover:bg-navy-800 disabled:opacity-60"
              >
                Sync now
              </ActionButton>
            </form>
            <a
              href={sheetCsvUrl().replace("/export?format=csv&gid=0", "/edit")}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-semibold text-navy-600 underline-offset-2 hover:underline"
            >
              Open the sheet ↗
            </a>
          </div>
          <p className="mt-3 text-xs text-navy-400">
            Auto-sync: point a scheduler at <code className="rounded bg-navy-50 px-1">/api/sync?secret=…</code>{" "}
            every few minutes (set <code className="rounded bg-navy-50 px-1">SYNC_SECRET</code>). The
            sheet must be shared &quot;Anyone with the link: Viewer&quot; or published to the web.
          </p>
        </section>

        {/* Invite */}
        <section className="rounded-xl border border-navy-100 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-wide text-navy-500">Invite a member</h2>
          <p className="mt-1 text-sm text-navy-500">
            Add an email to generate a unique invite link. Paste it into your announcement email — the
            recipient sets their name and photo, then they&apos;re in.
          </p>
          <form action={createInvite} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              name="email"
              type="email"
              required
              placeholder="person@email.com"
              className="flex-1 rounded-lg border border-navy-200 px-3 py-2.5 text-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-200"
            />
            <select
              name="role"
              defaultValue="MEMBER"
              className="rounded-lg border border-navy-200 px-3 py-2.5 text-sm outline-none focus:border-green-400"
            >
              <option value="MEMBER">Member</option>
              <option value="MODERATOR">Moderator (can post roles)</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-green-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-green-600"
            >
              Create invite
            </button>
          </form>
        </section>

        {/* Pending invites */}
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-navy-500">
            Pending invites ({pendingInvites.length})
          </h2>
          {pendingInvites.length === 0 ? (
            <p className="rounded-xl border border-dashed border-navy-200 bg-white p-6 text-center text-sm text-navy-400">
              No pending invites. Create one above.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {pendingInvites.map((invite) => {
                const link = `${baseUrl}/invite/${invite.token}`;
                return (
                  <li
                    key={invite.id}
                    className="rounded-xl border border-navy-100 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-semibold text-navy-900">{invite.email}</span>
                        <span className="ml-2 rounded-full bg-navy-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-navy-600">
                          {invite.role.toLowerCase()}
                        </span>
                      </div>
                      <form action={revokeInvite.bind(null, invite.id)}>
                        <button
                          type="submit"
                          className="text-xs font-semibold text-red-500 hover:text-red-700"
                        >
                          Revoke
                        </button>
                      </form>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <input
                        readOnly
                        value={link}
                        className="flex-1 truncate rounded-lg border border-navy-100 bg-navy-50 px-3 py-2 text-xs text-navy-600"
                      />
                      <CopyButton value={link} label="Copy link" />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Members */}
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-navy-500">
            Members ({activeCount} active)
          </h2>
          <div className="overflow-hidden rounded-xl border border-navy-100 bg-white shadow-sm">
            <ul className="divide-y divide-navy-50">
              {members.map((m) => {
                const removed = m.status === "REMOVED";
                const isSelf = m.id === admin.id;
                return (
                  <li
                    key={m.id}
                    className={`flex flex-wrap items-center gap-3 px-4 py-3 ${removed ? "bg-slate-50 opacity-70" : ""}`}
                  >
                    <Avatar user={m} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-navy-900">
                          {fullName(m)}
                        </span>
                        {m.role !== "MEMBER" && (
                          <span className="rounded-full bg-navy-900 px-2 py-0.5 text-[10px] font-bold uppercase text-green-300">
                            {m.role.toLowerCase()}
                          </span>
                        )}
                        {removed && (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-600">
                            removed
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs text-navy-400">{m.email}</div>
                    </div>

                    {!isSelf && (
                      <div className="flex items-center gap-2">
                        {m.role === "MEMBER" ? (
                          <form action={setRole.bind(null, m.id, "MODERATOR")}>
                            <button className="rounded-md border border-navy-200 px-2.5 py-1 text-xs font-semibold text-navy-600 transition hover:bg-navy-50">
                              Make moderator
                            </button>
                          </form>
                        ) : m.role === "MODERATOR" ? (
                          <form action={setRole.bind(null, m.id, "MEMBER")}>
                            <button className="rounded-md border border-navy-200 px-2.5 py-1 text-xs font-semibold text-navy-600 transition hover:bg-navy-50">
                              Remove moderator
                            </button>
                          </form>
                        ) : null}

                        {removed ? (
                          <form action={reinstateMember.bind(null, m.id)}>
                            <button className="rounded-md border border-green-300 px-2.5 py-1 text-xs font-semibold text-green-700 transition hover:bg-green-50">
                              Reinstate
                            </button>
                          </form>
                        ) : (
                          <form action={removeMember.bind(null, m.id)}>
                            <button className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50">
                              Remove
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                    {isSelf && <span className="text-xs font-medium text-navy-300">You</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
