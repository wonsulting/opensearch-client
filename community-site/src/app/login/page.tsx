import Link from "next/link";
import { redirect } from "next/navigation";
import BrandMark from "@/components/BrandMark";
import CopyButton from "@/components/CopyButton";
import { getCurrentUser } from "@/lib/auth";
import { requestMagicLink } from "./actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ link?: string; notfound?: string; email?: string; error?: string }>;
}) {
  if (await getCurrentUser()) redirect("/channels/hiring-now");

  const params = await searchParams;
  const link = params.link;

  return (
    <div className="flex flex-1 items-center justify-center bg-gradient-to-b from-navy-50 to-slate-100 px-4 py-16">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <BrandMark />
        </div>

        <div className="rounded-2xl bg-white p-8 shadow-xl shadow-navy-900/5 ring-1 ring-navy-100">
          <h1 className="text-2xl font-bold text-navy-900">Sign in</h1>
          <p className="mt-1 text-sm text-navy-500">
            Enter the email you were invited with and we&apos;ll send you a magic link to sign in.
          </p>

          {link ? (
            <div className="mt-6 rounded-xl border border-green-200 bg-green-50 p-4">
              <p className="text-sm font-semibold text-green-800">Your magic link is ready</p>
              <p className="mt-1 text-xs text-green-700">
                In production this is emailed to you automatically. For now, open it to sign in:
              </p>
              <div className="mt-3 flex items-center gap-2">
                <Link
                  href={link}
                  className="flex-1 rounded-lg bg-navy-900 px-4 py-2.5 text-center text-sm font-semibold text-green-300 transition hover:bg-navy-800"
                >
                  Open magic link →
                </Link>
                <CopyButton value={link} label="Copy" />
              </div>
            </div>
          ) : (
            <form action={requestMagicLink} className="mt-6 space-y-4">
              {params.notfound && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  We couldn&apos;t find an active member with{" "}
                  <span className="font-semibold">{params.email}</span>. You need an invite link
                  first — ask an admin.
                </div>
              )}
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-navy-800">
                  Email address
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@email.com"
                  className="mt-1 w-full rounded-lg border border-navy-200 px-3 py-2.5 text-navy-900 shadow-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-200"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-green-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-green-600"
              >
                Send magic link
              </button>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-navy-400">
          Members-only community for active Wonsulting Job Search Program clients.
        </p>
      </div>
    </div>
  );
}
