import { AuthView } from "@/components/auth-view";
export const metadata = { title: "Register your business" };
export default async function Register({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return <AuthView action="register" next={(await searchParams).next} />;
}
