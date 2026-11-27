import { AuthView } from "@/components/auth-view";
export const metadata = { title: "Reset password" };
export default function Forgot() {
  return <AuthView action="reset" />;
}
