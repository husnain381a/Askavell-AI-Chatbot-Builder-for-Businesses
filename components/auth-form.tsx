"use client";
import { useActionState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { authenticate } from "@/app/auth/actions";
import { ProfileFields } from "@/components/workspace/shared";
export function AuthForm({
  action,
  next,
  configured,
  invalid,
}: {
  action: "register" | "sign-in" | "reset" | "update";
  next?: string;
  configured: boolean;
  invalid?: boolean;
}) {
  const [state, submit, pending] = useActionState(authenticate, {});
  const businessRegistration = action === "register" && next !== "/invite";
  const label =
    action === "register"
      ? businessRegistration
        ? "Submit application"
        : "Create account"
      : action === "sign-in"
        ? "Sign in"
        : action === "reset"
          ? "Send reset link"
          : "Set new password";
  return (
    <form action={submit} className="stack-form">
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="next" value={next ?? ""} />
      {action !== "update" && (
        <label>
          Work email
          <input
            name="email"
            type="email"
            placeholder="you@company.com"
            autoComplete="email"
            required
          />
        </label>
      )}
      {action !== "reset" && (
        <label>
          {action === "update" ? "New password" : "Password"}
          <input
            name="password"
            type="password"
            placeholder={
              action === "sign-in" ? "Your password" : "At least 10 characters"
            }
            minLength={10}
            maxLength={200}
            autoComplete={
              action === "sign-in" ? "current-password" : "new-password"
            }
            required
          />
        </label>
      )}
      {businessRegistration && <ProfileFields />}
      {action === "sign-in" && (
        <Link className="inline-link" href="/forgot-password">
          Forgot password?
        </Link>
      )}
      {state.error && (
        <p className="error-banner" role="alert">
          {state.error}
        </p>
      )}
      {state.success && (
        <p className="success-banner" role="status">
          {state.success}
        </p>
      )}
      {invalid && !state.success && (
        <p className="error-banner" role="alert">
          This email link has expired or has already been used.
        </p>
      )}
      {!configured && (
        <p className="info-banner" role="status">
          Workspace setup is waiting for a Supabase connection.
        </p>
      )}
      <button
        className="button accent auth-submit"
        disabled={pending || !configured}
      >
        {pending ? "Please wait…" : label}
        <ArrowUpRight size={17} />
      </button>
    </form>
  );
}
