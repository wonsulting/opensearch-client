"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** Toggle the current member's reaction on a post (react = consent in Channel 1). */
export async function toggleReaction(postId: string, channelKey: string) {
  const user = await requireUser();

  const post = await prisma.post.findUnique({ where: { id: postId }, select: { status: true } });
  if (!post) return;
  // No new interest on filled roles (but allow removing an existing reaction).
  const existing = await prisma.reaction.findUnique({
    where: { postId_userId: { postId, userId: user.id } },
  });

  if (existing) {
    await prisma.reaction.delete({ where: { id: existing.id } });
  } else if (post.status !== "FILLED") {
    await prisma.reaction.create({ data: { postId, userId: user.id } });
  }

  revalidatePath(`/channels/${channelKey}`);
}

/** Post a role/resource into a channel. Restricted to admins & moderators. */
export async function createPost(formData: FormData) {
  const user = await requireUser();
  if (user.role !== "ADMIN" && user.role !== "MODERATOR") {
    throw new Error("Only moderators can post right now.");
  }

  const channelKey = String(formData.get("channelKey") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const company = String(formData.get("company") ?? "").trim();
  const location = String(formData.get("location") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const applyUrl = String(formData.get("applyUrl") ?? "").trim();

  if (!title) throw new Error("A title is required.");

  const channel = await prisma.channel.findUnique({ where: { key: channelKey } });
  if (!channel) throw new Error("Unknown channel.");

  await prisma.post.create({
    data: {
      channelId: channel.id,
      authorId: user.id,
      title,
      company: company || null,
      location: location || null,
      body,
      applyUrl: applyUrl || null,
    },
  });

  revalidatePath(`/channels/${channelKey}`);
}
