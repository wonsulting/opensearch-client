import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import { prisma } from "@/lib/prisma";
import { acceptInvite } from "./actions";
import PhotoField from "./PhotoField";

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { token } = await params;
  const { error } = await searchParams;
  const invite = await prisma.invite.findUnique({ where: { token } });

  const invalid = !invite || invite.status === "REVOKED";
  const used = invite?.status === "ACCEPTED";

  return (
    <div className="flex flex-1 items-center justify-center bg-gradient-to-b from-navy-50 to-slate-100 px-4 py-12">
      <div className="w-full max-w-lg">
        <div className="mb-8 flex justify-center">
          <BrandMark />
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-xl shadow-navy-900/5 ring-1 ring-navy-100">
          <div className="bg-navy-900 px-8 py-6 text-white">
            <h1 className="text-xl font-bold">Join the Wonsulting Community</h1>
            <p className="mt-1 text-sm text-navy-200">
              Real opportunities from our hiring network, put in front of you every week.
            </p>
          </div>

          {invalid ? (
            <div className="p-8 text-center">
              <p className="text-lg font-semibold text-navy-900">This invite link isn&apos;t valid.</p>
              <p className="mt-2 text-sm text-navy-500">
                It may have been revoked or mistyped. Please ask your Wonsulting coach for a fresh
                invite.
              </p>
            </div>
          ) : used ? (
            <div className="p-8 text-center">
              <p className="text-lg font-semibold text-navy-900">This invite has already been used.</p>
              <p className="mt-2 text-sm text-navy-500">
                If that was you, just sign in with your email.
              </p>
              <Link
                href="/login"
                className="mt-5 inline-block rounded-lg bg-green-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-green-600"
              >
                Go to sign in
              </Link>
            </div>
          ) : (
            <div className="p-8">
              <div className="mb-6 rounded-xl border border-navy-100 bg-navy-50 p-4">
                <p className="text-sm font-semibold text-navy-900">Community rules to join</p>
                <ul className="mt-2 space-y-1.5 text-sm text-navy-600">
                  <li className="flex gap-2">
                    <span className="text-green-600">✓</span> Use your{" "}
                    <span className="font-medium">real first and last name</span>.
                  </li>
                  <li className="flex gap-2">
                    <span className="text-green-600">✓</span> Add a clear{" "}
                    <span className="font-medium">profile photo</span>.
                  </li>
                  <li className="flex gap-2">
                    <span className="text-green-600">✓</span> Accounts that don&apos;t meet this are
                    removed — it keeps recruiters trusting our referrals.
                  </li>
                </ul>
              </div>

              {error && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}

              <form action={acceptInvite} className="space-y-4">
                <input type="hidden" name="token" value={token} />

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="firstName" className="block text-sm font-medium text-navy-800">
                      First name
                    </label>
                    <input
                      id="firstName"
                      name="firstName"
                      required
                      autoComplete="given-name"
                      className="mt-1 w-full rounded-lg border border-navy-200 px-3 py-2.5 outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-200"
                    />
                  </div>
                  <div>
                    <label htmlFor="lastName" className="block text-sm font-medium text-navy-800">
                      Last name
                    </label>
                    <input
                      id="lastName"
                      name="lastName"
                      required
                      autoComplete="family-name"
                      className="mt-1 w-full rounded-lg border border-navy-200 px-3 py-2.5 outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-200"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-navy-800">Email</label>
                  <input
                    value={invite!.email}
                    readOnly
                    className="mt-1 w-full cursor-not-allowed rounded-lg border border-navy-200 bg-navy-50 px-3 py-2.5 text-navy-500"
                  />
                  <p className="mt-1 text-xs text-navy-400">
                    You were invited with this email — it can&apos;t be changed here.
                  </p>
                </div>

                <PhotoField />

                <button
                  type="submit"
                  className="w-full rounded-lg bg-green-500 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-green-600"
                >
                  Join the community
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
