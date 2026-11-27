import { AuthView } from "@/components/auth-view";
import { currentUser } from "@/lib/server/auth";
import { redirect } from "next/navigation";
export const metadata = { title: "Set password" };
export default async function Reset() {
  if (!(await currentUser())) redirect("/forgot-password");
  return <AuthView action="update" />;
}
