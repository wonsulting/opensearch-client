"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Avatar from "@/components/Avatar";
import { signOut } from "@/app/(app)/actions";
import { fullName } from "@/lib/format";

type ChannelLink = {
  key: string;
  name: string;
  emoji: string;
  consentOnReact: boolean;
};

type SidebarUser = {
  firstName: string;
  lastName: string;
  photoUrl: string | null;
  role: string;
};

export default function Sidebar({
  channels,
  user,
}: {
  channels: ChannelLink[];
  user: SidebarUser;
}) {
  const pathname = usePathname();

  return (
    <aside className="flex w-72 shrink-0 flex-col bg-navy-900 text-navy-100">
      {/* Workspace header */}
      <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-green-400 text-base font-black text-navy-900">
          W
        </span>
        <div className="leading-tight">
          <div className="text-sm font-bold text-white">Wonsulting</div>
          <div className="text-[11px] font-medium text-navy-300">Community</div>
        </div>
      </div>

      {/* Channels */}
      <nav className="scroll-thin flex-1 overflow-y-auto px-2 py-4">
        <Link
          href="/start-here"
          className={`mb-3 flex items-center gap-2 rounded-md px-2 py-2 text-sm transition ${
            pathname === "/start-here"
              ? "bg-white/15 font-semibold text-white"
              : "text-navy-100 hover:bg-white/10"
          }`}
        >
          <span className="text-base">🚀</span> Start here
        </Link>

        <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-navy-400">
          Channels
        </p>
        <ul className="space-y-0.5">
          {channels.map((c) => {
            const href = `/channels/${c.key}`;
            const active = pathname === href;
            return (
              <li key={c.key}>
                <Link
                  href={href}
                  className={`group flex items-start gap-2 rounded-md px-2 py-2 text-sm transition ${
                    active
                      ? "bg-green-400 font-semibold text-navy-900"
                      : "text-navy-100 hover:bg-white/10"
                  }`}
                >
                  <span className={`mt-0.5 text-base ${active ? "" : "opacity-70"}`}>{c.emoji}</span>
                  <span className="flex-1">
                    {c.name}
                    {c.consentOnReact && (
                      <span
                        className={`ml-1.5 align-middle text-[10px] font-semibold uppercase ${
                          active ? "text-navy-700" : "text-green-400"
                        }`}
                        title="Reacting shares your resume with the recruiter"
                      >
                        · consent
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        {user.role === "ADMIN" && (
          <div className="mt-6">
            <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-navy-400">
              Admin
            </p>
            <Link
              href="/admin"
              className={`flex items-center gap-2 rounded-md px-2 py-2 text-sm transition ${
                pathname.startsWith("/admin")
                  ? "bg-white/15 font-semibold text-white"
                  : "text-navy-100 hover:bg-white/10"
              }`}
            >
              <span className="text-base">⚙️</span> Manage community
            </Link>
          </div>
        )}
      </nav>

      {/* User footer */}
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2.5">
          <Avatar user={user} size="sm" />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-semibold text-white">{fullName(user)}</div>
            <div className="text-[11px] capitalize text-navy-300">{user.role.toLowerCase()}</div>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              className="rounded-md px-2 py-1 text-xs font-medium text-navy-300 transition hover:bg-white/10 hover:text-white"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
