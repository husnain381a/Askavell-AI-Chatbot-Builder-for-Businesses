import { AuthView } from "@/components/auth-view";
export const metadata = { title: "Sign in" };
export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; callback?: string }>;
}) {
  const { next, callback } = await searchParams;
  return (
    <AuthView action="sign-in" next={next} invalid={callback === "invalid"} />
  );
}
