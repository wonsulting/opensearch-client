import { redirect } from "next/navigation";
import { getCurrentUser, landingPath } from "@/lib/auth";

export default async function Home() {
  const user = await getCurrentUser();
  if (user) {
    redirect(landingPath(user));
  }
  redirect("/login");
}
