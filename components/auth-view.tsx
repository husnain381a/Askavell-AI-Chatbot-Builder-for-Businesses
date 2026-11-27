import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "./brand";
import { AuthForm } from "./auth-form";
import { serviceConfigured } from "@/lib/server/env";
import { brand } from "@/lib/config";

const content = {
  register: {
    title: "Register your business",
    body: "Enter your business details and choose a password. You can sign in once a platform administrator approves your application.",
  },
  "sign-in": {
    title: "Sign in to your workspace",
    body: "Manage your knowledge, models and published bots.",
  },
  reset: {
    title: "Reset your password",
    body: "Enter your account email and we’ll send a reset link.",
  },
  update: {
    title: "Set a new password",
    body: "Choose a password with at least 10 characters.",
  },
};
export function AuthView({
  action,
  next,
  invalid,
}: {
  action: keyof typeof content;
  next?: string;
  invalid?: boolean;
}) {
  const teamInvite = action === "register" && next === "/invite";
  const { title, body } = teamInvite
    ? {
        title: "Create your team account",
        body: "Verify your work email to accept the invitation.",
      }
    : content[action];
  return (
    <main id="main" className="auth-layout">
      <div className="auth-panel">
        <div className="auth-nav">
          <Brand />
          <Link className="soft-link" href="/">
            <ArrowLeft size={15} /> Back to home
          </Link>
        </div>
        <div className="auth-form-wrap">
          <h1>{title}</h1>
          <p>{body}</p>
          <AuthForm
            action={action}
            next={next}
            invalid={invalid}
            configured={serviceConfigured()}
          />
          {action === "register" ? (
            <p className="auth-bottom">
              Already have an account? <Link href="/sign-in">Sign in</Link>
            </p>
          ) : action === "sign-in" ? (
            <p className="auth-bottom">
              New to {brand.name}? <Link href="/register">Apply for access</Link>
            </p>
          ) : (
            <p className="auth-bottom">
              <Link href="/sign-in">Return to sign in</Link>
            </p>
          )}
        </div>
      </div>
      <aside className="auth-aside">
        <div className="auth-aside-art">
          <div className="auth-aside-copy">
            <strong>Build a bot around your business.</strong>
            <p>
              Connect your models, choose your knowledge, and approve what your
              customers can see.
            </p>
          </div>
        </div>
      </aside>
    </main>
  );
}
