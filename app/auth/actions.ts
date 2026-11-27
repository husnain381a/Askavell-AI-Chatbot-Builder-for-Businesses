"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { authClient, currentUser, loginAllowed } from "@/lib/server/auth";
import { db, rpc } from "@/lib/server/db";
import { appOrigin, serviceConfigured } from "@/lib/server/env";
import { digest, ipKey, limit } from "@/lib/server/security";
import { application } from "@/lib/validation";

export type AuthState = { error?: string; success?: string };
const emailSchema = z.email().max(200);
const passwordSchema = z.string().min(10).max(200);
export async function authenticate(
  _state: AuthState,
  form: FormData,
): Promise<AuthState> {
  if (!serviceConfigured())
    return {
      error: "Supabase is required to create or sign in to a workspace.",
    };
  const action = form.get("action");
  const email = emailSchema.safeParse(form.get("email"));
  const password = passwordSchema.safeParse(form.get("password"));
  if (action !== "update" && !email.success)
    return { error: "Enter a valid email address." };
  if (action !== "reset" && !password.success)
    return { error: "Enter a password of at least 10 characters." };
  const next = String(form.get("next") ?? "");
  const invited = next === "/invite";
  const destination = invited ? next : "/app";
  if (action === "register" && !invited && email.success && password.success) {
    const details = application.safeParse({
      name: form.get("name"),
      website: form.get("website") ?? "",
      contact: form.get("contact"),
      industry: form.get("industry"),
      description: form.get("description"),
    });
    if (!details.success)
      return {
        error: "Complete the business details and check the website address.",
      };
    if (Buffer.byteLength(password.data, "utf8") > 72)
      return { error: "Choose a password of at most 72 bytes." };
    try {
      const ip = ipKey(new Request(appOrigin(), { headers: await headers() }));
      const address = email.data.toLowerCase();
      const rates = await Promise.all([
        limit("registration:ip:" + ip, 12),
        limit("registration:email:" + digest(address), 3),
      ]);
      if (rates.some((rate) => !rate.allowed))
        return { error: "Too many attempts. Try again in a minute." };
      const { error } = await db().auth.admin.createUser({
        email: address,
        password: password.data,
        email_confirm: false,
        app_metadata: { rag_business_registration: details.data },
      });
      if (
        error &&
        !["email_exists", "user_already_exists"].includes(error.code ?? "")
      ) {
        return {
          error:
            error.code === "weak_password"
              ? "Choose a stronger password and try again."
              : "We couldn't submit the application. Please try again.",
        };
      }
      return {
        success:
          "Application submitted. You can sign in after a platform administrator approves your business.",
      };
    } catch {
      return {
        error: "Registration is temporarily unavailable. Please try again.",
      };
    }
  }
  const auth = await authClient();
  if (action === "register" && email.success && password.success) {
    const { error, data } = await auth.auth.signUp({
      email: email.data,
      password: password.data,
      options: {
        emailRedirectTo:
          appOrigin() +
          "/auth/callback?next=" +
          encodeURIComponent(destination),
      },
    });
    if (error)
      return {
        error:
          "Sign-up could not be completed. Try another password or sign in if you already have an account.",
      };
    if (data.session) redirect(destination);
    return {
      success:
        "Check your inbox for a verification link, then reopen your team invitation.",
    };
  }
  if (action === "sign-in" && email.success && password.success) {
    const { data, error } = await auth.auth.signInWithPassword({
      email: email.data,
      password: password.data,
    });
    if (error || !data.user)
      return {
        error:
          "Sign-in is unavailable. Check your credentials and make sure your access has been approved.",
      };
    if (!invited) {
      const allowed = await loginAllowed(data.user.id).catch(() => false);
      if (!allowed) {
        await auth.auth.signOut({ scope: "local" });
        return {
          error:
            "Sign-in is unavailable. Check your credentials and make sure your access has been approved.",
        };
      }
      if (
        await rpc<boolean>("rag_is_admin", { p_actor: data.user.id }).catch(
          () => false,
        )
      )
        redirect("/admin");
    }
    redirect(destination);
  }
  if (action === "reset" && email.success) {
    if (
      await rpc<boolean>("rag_business_recovery", {
        p_email: email.data,
      }).catch(() => false)
    ) {
      await auth.auth.resetPasswordForEmail(email.data, {
        redirectTo: appOrigin() + "/auth/callback?next=%2Freset-password",
      });
    }
    return {
      success:
        "If this email has an account, you’ll receive a password reset link.",
    };
  }
  if (action === "update" && password.success) {
    if (!(await currentUser()))
      return { error: "Sign in to change your password." };
    const { error } = await auth.auth.updateUser({ password: password.data });
    if (error)
      return {
        error:
          "The reset could not be completed. Request a new password reset link.",
      };
    redirect("/app");
  }
  return { error: "Try again with valid details." };
}
export async function signOut() {
  if (serviceConfigured()) await (await authClient()).auth.signOut();
  redirect("/sign-in");
}
