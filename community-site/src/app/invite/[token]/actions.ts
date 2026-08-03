"use server";

import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { startSession } from "@/lib/auth";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");
const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // 4MB
const ALLOWED = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
]);

/** Persist an uploaded avatar to /public/uploads and return its public path. */
async function savePhoto(file: File): Promise<string> {
  const ext = ALLOWED.get(file.type);
  if (!ext) throw new Error("Please upload a JPG, PNG, WEBP or GIF image.");
  if (file.size === 0) throw new Error("Please choose a profile photo.");
  if (file.size > MAX_PHOTO_BYTES) throw new Error("Photo must be smaller than 4MB.");

  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(UPLOAD_DIR, name), bytes);
  return `/uploads/${name}`;
}

function fail(token: string, message: string): never {
  redirect(`/invite/${token}?error=${encodeURIComponent(message)}`);
}

export async function acceptInvite(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const photo = formData.get("photo");

  const invite = await prisma.invite.findUnique({ where: { token } });
  if (!invite || invite.status === "REVOKED") {
    fail(token, "This invite link is not valid.");
  }
  if (invite.status === "ACCEPTED") {
    redirect("/login");
  }
  if (!firstName || !lastName) {
    fail(token, "Please enter your real first and last name.");
  }
  if (!(photo instanceof File)) {
    fail(token, "Please choose a profile photo.");
  }

  const email = invite.email.trim().toLowerCase();

  // If somehow the email already has an account, just send them to sign in.
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    await prisma.invite.update({
      where: { id: invite.id },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });
    redirect("/login");
  }

  let photoUrl: string;
  try {
    photoUrl = await savePhoto(photo);
  } catch (e) {
    fail(token, e instanceof Error ? e.message : "Could not save your photo.");
  }

  const user = await prisma.user.create({
    data: {
      email,
      firstName,
      lastName,
      photoUrl,
      role: invite.role,
      status: "ACTIVE",
    },
  });

  await prisma.invite.update({
    where: { id: invite.id },
    data: { status: "ACCEPTED", acceptedAt: new Date() },
  });

  await startSession(user.id);
  // New members go through "Start here" onboarding first (handled by "/").
  redirect("/");
}
