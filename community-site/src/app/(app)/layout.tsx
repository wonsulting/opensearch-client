import Sidebar from "@/components/Sidebar";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const channels = await prisma.channel.findMany({ orderBy: { sortOrder: "asc" } });

  return (
    <div className="flex h-screen w-full overflow-hidden">
      <Sidebar
        channels={channels.map((c) => ({
          key: c.key,
          name: c.name,
          emoji: c.emoji,
          consentOnReact: c.consentOnReact,
        }))}
        user={{
          firstName: user.firstName,
          lastName: user.lastName,
          photoUrl: user.photoUrl,
          role: user.role,
        }}
      />
      <main className="flex flex-1 flex-col overflow-hidden bg-slate-50">{children}</main>
    </div>
  );
}
