"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, generateToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { syncHiringNowFromSheet } from "@/lib/sheet";

export async function syncFromSheet() {
  const admin = await requireAdmin();
  const r = await syncHiringNowFromSheet(admin.id);
  revalidatePath("/admin");
  revalidatePath("/channels/hiring-now");
  if (!r.ok) {
    redirect("/admin?syncError=" + encodeURIComponent(r.error ?? "Sync failed."));
  }
  const summary = `Added ${r.created}, updated ${r.updated}, marked filled ${r.filled} (from ${r.eligible} eligible rows).`;
  redirect("/admin?synced=" + encodeURIComponent(summary));
}

export async function createInvite(formData: FormData) {
  const admin = await requireAdmin();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const roleRaw = String(formData.get("role") ?? "MEMBER");
  const role = roleRaw === "MODERATOR" ? "MODERATOR" : "MEMBER";

  if (!email || !email.includes("@")) {
    redirect("/admin?error=" + encodeURIComponent("Enter a valid email address."));
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser && existingUser.status === "ACTIVE") {
    redirect("/admin?error=" + encodeURIComponent(`${email} is already a member.`));
  }

  const pending = await prisma.invite.findFirst({ where: { email, status: "PENDING" } });
  if (pending) {
    redirect("/admin?error=" + encodeURIComponent(`${email} already has a pending invite.`));
  }

  await prisma.invite.create({
    data: { email, role, token: generateToken(), createdById: admin.id },
  });

  revalidatePath("/admin");
}

export async function revokeInvite(id: string) {
  await requireAdmin();
  await prisma.invite.update({ where: { id }, data: { status: "REVOKED" } });
  revalidatePath("/admin");
}

export async function removeMember(id: string) {
  const admin = await requireAdmin();
  if (id === admin.id) return; // never remove yourself
  await prisma.user.update({ where: { id }, data: { status: "REMOVED" } });
  await prisma.session.deleteMany({ where: { userId: id } }); // kick active sessions
  revalidatePath("/admin");
}

export async function reinstateMember(id: string) {
  await requireAdmin();
  await prisma.user.update({ where: { id }, data: { status: "ACTIVE" } });
  revalidatePath("/admin");
}

export async function setRole(id: string, role: "MEMBER" | "MODERATOR") {
  const admin = await requireAdmin();
  if (id === admin.id) return; // don't change your own role here
  await prisma.user.update({ where: { id }, data: { role } });
  revalidatePath("/admin");
}
