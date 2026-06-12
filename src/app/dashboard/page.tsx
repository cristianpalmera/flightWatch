import { redirect } from "next/navigation";
import { getSessionUserId } from "@/lib/auth/session";
import DashboardClient from "./client";

export default async function DashboardPage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");
  return <DashboardClient />;
}
