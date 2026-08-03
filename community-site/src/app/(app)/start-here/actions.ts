"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { saveUpload, RESUME_TYPES } from "@/lib/upload";

const MAX_RESUME_BYTES = 8 * 1024 * 1024; // 8MB

export async function completeOnboarding(formData: FormData) {
  const user = await requireUser();
  const file = formData.get("resume");

  let resume: { url: string; name: string } | null = null;
  if (file instanceof File && file.size > 0) {
    try {
      resume = await saveUpload(file, {
        allowed: RESUME_TYPES,
        maxBytes: MAX_RESUME_BYTES,
        label: "master resume (PDF or Word doc)",
      });
    } catch (e) {
      redirect("/start-here?error=" + encodeURIComponent(e instanceof Error ? e.message : "Upload failed."));
    }
  } else if (!user.resumeUrl) {
    redirect("/start-here?error=" + encodeURIComponent("Please upload your master resume to continue."));
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      onboardedAt: user.onboardedAt ?? new Date(),
      ...(resume ? { resumeUrl: resume.url, resumeName: resume.name } : {}),
    },
  });

  revalidatePath("/start-here");

  // First time through → into the community. Re-visits just save and stay.
  if (!user.onboardedAt) redirect("/channels/hiring-now");
  redirect("/start-here?saved=1");
}
