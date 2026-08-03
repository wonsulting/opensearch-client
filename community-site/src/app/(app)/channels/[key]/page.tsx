import { notFound, redirect } from "next/navigation";
import Avatar from "@/components/Avatar";
import PostComposer from "@/components/PostComposer";
import ReactButton from "@/components/ReactButton";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { fullName, timeAgo } from "@/lib/format";

export default async function ChannelPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const user = await requireUser();

  // Members must finish "Start here" (incl. master resume) before browsing.
  if (user.role === "MEMBER" && !user.onboardedAt) redirect("/start-here");

  const channel = await prisma.channel.findUnique({ where: { key } });
  if (!channel) notFound();

  const posts = await prisma.post.findMany({
    where: { channelId: channel.id },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }], // OPEN before FILLED
    include: {
      author: true,
      reactions: { include: { user: true }, orderBy: { createdAt: "asc" } },
    },
  });

  const canPost = user.role === "ADMIN" || user.role === "MODERATOR";
  const canModerate = canPost; // admins + moderators can see resumes / recruiter contact
  const variant = channel.key === "resources" ? "resource" : "job";

  return (
    <div className="flex h-full flex-col">
      {/* Channel header */}
      <header className="border-b border-navy-100 bg-white px-6 py-4">
        <div className="flex items-center gap-2">
          <span className="text-lg">{channel.emoji}</span>
          <h1 className="text-lg font-bold text-navy-900">{channel.name}</h1>
        </div>
        <p className="mt-0.5 text-sm text-navy-500">{channel.description}</p>
        {channel.consentOnReact && (
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800 ring-1 ring-green-200">
            <span aria-hidden="true">🙋</span>
            <span>
              <span className="font-semibold">Reacting = consent.</span> React to a role and we&apos;ll
              pull your master resume and share it directly with the recruiter. Being interested
              isn&apos;t a guarantee of an interview — the recruiter reaches out directly if they want
              to move forward.
            </span>
          </div>
        )}
      </header>

      {/* Feed */}
      <div className="scroll-thin flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto max-w-3xl">
          {canPost && <PostComposer channelKey={channel.key} variant={variant} />}

          {posts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-navy-200 bg-white p-10 text-center">
              <p className="text-sm font-semibold text-navy-700">Nothing here yet.</p>
              <p className="mt-1 text-sm text-navy-400">
                {canPost
                  ? "Be the first to post — or sync roles from the spreadsheet in Manage community."
                  : "Check back soon — new roles land here regularly."}
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {posts.map((post) => {
                const reacted = post.reactions.some((r) => r.userId === user.id);
                const filled = post.status === "FILLED";
                return (
                  <li
                    key={post.id}
                    className={`rounded-xl border bg-white p-5 shadow-sm ${
                      filled ? "border-navy-100 opacity-75" : "border-navy-100"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar user={post.author} size="sm" />
                      <div className="text-sm leading-tight">
                        <span className="font-semibold text-navy-900">{fullName(post.author)}</span>
                        <span className="ml-2 text-xs text-navy-400">{timeAgo(post.createdAt)}</span>
                      </div>
                      {filled && (
                        <span className="ml-auto rounded-full bg-green-100 px-2.5 py-1 text-xs font-bold text-green-800">
                          🎉 Job is filled!
                        </span>
                      )}
                    </div>

                    <div className="mt-3">
                      <h3 className="text-base font-bold text-navy-900">{post.title}</h3>
                      {(post.company || post.location) && (
                        <p className="mt-0.5 text-sm font-medium text-navy-600">
                          {[post.company, post.location].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      {post.body && (
                        <p className="mt-2 whitespace-pre-wrap text-sm text-navy-600">{post.body}</p>
                      )}
                      {post.applyUrl && !filled && (
                        <a
                          href={post.applyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex items-center gap-1 rounded-lg bg-navy-900 px-3.5 py-2 text-sm font-semibold text-green-300 transition hover:bg-navy-800"
                        >
                          {variant === "resource" ? "Open resource" : "Apply directly"} →
                        </a>
                      )}
                    </div>

                    {/* Recruiter contact — admins & moderators only. */}
                    {canModerate && (post.recruiterName || post.recruiterContact) && (
                      <p className="mt-3 rounded-md bg-navy-50 px-3 py-1.5 text-xs text-navy-500">
                        <span className="font-semibold text-navy-600">Contact:</span>{" "}
                        {post.recruiterName}
                        {post.recruiterContact ? ` · ${post.recruiterContact}` : ""}
                      </p>
                    )}

                    <div className="mt-4 flex items-center justify-between border-t border-navy-50 pt-3">
                      {filled ? (
                        <span className="text-sm font-medium text-navy-400">
                          This role is no longer accepting interest.
                          {post.reactions.length > 0 && ` ${post.reactions.length} reacted.`}
                        </span>
                      ) : (
                        <ReactButton
                          postId={post.id}
                          channelKey={channel.key}
                          reacted={reacted}
                          count={post.reactions.length}
                          consentOnReact={channel.consentOnReact}
                        />
                      )}
                    </div>

                    {/* Who consented — admins & moderators, for forwarding resumes. */}
                    {canModerate && channel.consentOnReact && post.reactions.length > 0 && (
                      <div className="mt-3 rounded-lg bg-navy-50 px-3 py-2.5">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-navy-500">
                          Interested · consented to resume share ({post.reactions.length})
                        </p>
                        <ul className="mt-2 space-y-1.5">
                          {post.reactions.map((r) => (
                            <li
                              key={r.id}
                              className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-navy-700 ring-1 ring-navy-100"
                            >
                              <Avatar user={r.user} size="sm" className="!h-5 !w-5 !text-[9px]" />
                              <span>{fullName(r.user)}</span>
                              <span className="text-navy-400">· {r.user.email}</span>
                              {r.user.resumeUrl ? (
                                <a
                                  href={r.user.resumeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="ml-auto rounded-md bg-green-500 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-green-600"
                                >
                                  📄 Resume
                                </a>
                              ) : (
                                <span className="ml-auto text-[11px] text-amber-600">no resume</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
