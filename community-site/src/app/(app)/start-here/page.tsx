import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import ResumeField from "./ResumeField";
import { completeOnboarding } from "./actions";

const CHANNEL_HOWTO: Record<string, string> = {
  "hiring-now":
    "React to any role you're interested in. That reaction is your go-ahead for us to pull your master resume and send it directly to the recruiter for that role.",
  weekly: "Curated live roles from across the web. Apply directly using the link on each post.",
  resources: "Guides, templates, and tools from the Wonsulting team to sharpen your search.",
};

export default async function StartHerePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const user = await requireUser();
  const { error, saved } = await searchParams;
  const channels = await prisma.channel.findMany({ orderBy: { sortOrder: "asc" } });
  const firstTime = !user.onboardedAt;

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-6 py-8">
        {/* Hero */}
        <div className="rounded-2xl bg-navy-900 p-8 text-white">
          <p className="text-xs font-bold uppercase tracking-widest text-green-400">Start here</p>
          <h1 className="mt-2 text-2xl font-bold">
            Welcome to the Wonsulting Community{user.firstName ? `, ${user.firstName}` : ""} 👋
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-navy-200">
            This is a direct bridge between you and companies that are hiring. Recruiters, hiring
            managers, and founders in our network bring live roles here — you get first look and a
            warm, vetted introduction. Here&apos;s everything you need to know before you dive in.
          </p>
        </div>

        {saved && (
          <div className="mt-6 rounded-lg border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-800">
            ✅ Saved. Your master resume is up to date.
          </div>
        )}

        {/* How the channels work */}
        <section className="mt-8">
          <h2 className="text-sm font-bold uppercase tracking-wide text-navy-500">
            The channels & how they work
          </h2>
          <div className="mt-3 space-y-3">
            {channels.map((c) => (
              <div key={c.key} className="rounded-xl border border-navy-100 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{c.emoji}</span>
                  <h3 className="font-bold text-navy-900">{c.name}</h3>
                </div>
                <p className="mt-1 text-sm text-navy-600">{c.description}</p>
                <p className="mt-2 rounded-lg bg-navy-50 px-3 py-2 text-sm font-medium text-navy-700">
                  👉 {CHANNEL_HOWTO[c.key] ?? "Browse posts and engage."}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Important disclaimer */}
        <section className="mt-8">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-amber-800">
              ⚠️ Please read: how interest works
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-amber-900">
              Reacting to a role shares your resume with that recruiter — but{" "}
              <span className="font-semibold">
                being interested is not a guarantee of an interview.
              </span>{" "}
              The recruiter, hiring manager, or founder decides who to move forward with. If they
              want to interview you, <span className="font-semibold">they&apos;ll reach out to you
              directly.</span> Please don&apos;t expect a response for every role you react to.
            </p>
          </div>
        </section>

        {/* Master resume */}
        <section className="mt-8">
          <div className="rounded-xl border border-navy-100 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wide text-navy-500">
              Your master resume {firstTime && <span className="text-red-500">*</span>}
            </h2>
            <p className="mt-1 text-sm text-navy-600">
              Upload the resume you want shared with recruiters when you react to a role in{" "}
              <span className="font-medium">Hiring Now</span>. This is the exact file a recruiter,
              hiring manager, or founder receives — make it your strongest, most general version.
            </p>

            {error && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            {user.resumeUrl && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
                <span>📄</span>
                <span className="font-medium">{user.resumeName ?? "Resume on file"}</span>
                <a
                  href={user.resumeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto font-semibold underline-offset-2 hover:underline"
                >
                  View
                </a>
              </div>
            )}

            <form action={completeOnboarding} className="mt-4 space-y-4">
              <ResumeField currentName={user.resumeName} />
              <button
                type="submit"
                className="rounded-lg bg-green-500 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-green-600"
              >
                {firstTime ? "Finish & enter the community →" : "Save resume"}
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
