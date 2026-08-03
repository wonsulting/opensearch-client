"use server";

import { redirect } from "next/navigation";
import { createMagicLink } from "@/lib/auth";
import { getBaseUrl } from "@/lib/url";

export async function requestMagicLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) redirect("/login?error=missing");

  const baseUrl = await getBaseUrl();
  const link = await createMagicLink(email, baseUrl);

  if (!link) {
    // Don't reveal whether an email exists — but in the MVP we still guide the
    // admin. A non-member simply gets no link.
    redirect(`/login?notfound=1&email=${encodeURIComponent(email)}`);
  }

  redirect(`/login?link=${encodeURIComponent(link)}`);
}
