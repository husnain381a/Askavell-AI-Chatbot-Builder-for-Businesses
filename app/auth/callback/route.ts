import { NextResponse } from "next/server";
import { authClient } from "@/lib/server/auth";
import { appOrigin, serviceConfigured } from "@/lib/server/env";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const next = url.searchParams.get("next");
  const destination =
    next === "/reset-password" || next === "/invite" ? next : "/app";
  if (serviceConfigured()) {
    const auth = await authClient();
    const result = code
      ? await auth.auth.exchangeCodeForSession(code)
      : hash && (type === "signup" || type === "recovery" || type === "email")
        ? await auth.auth.verifyOtp({ token_hash: hash, type })
        : null;
    if (result && !result.error)
      return NextResponse.redirect(appOrigin() + destination);
  }
  return NextResponse.redirect(appOrigin() + "/sign-in?callback=invalid");
}
