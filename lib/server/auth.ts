import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { AppError } from "../errors";
import { platformConfig, serviceConfigured } from "./env";
import { rpc } from "./db";

export async function authClient() {
  const jar = await cookies();
  const { url, publishable } = platformConfig();
  return createServerClient(url, publishable, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        try {
          for (const { name, value, options } of values)
            jar.set(name, value, options);
        } catch {
          // Proxy refreshes cookies during page rendering.
        }
      },
    },
  });
}
export const verifiedUser = cache(async () => {
  if (!serviceConfigured()) return null;
  const auth = await authClient();
  const { data } = await auth.auth.getUser();
  return data.user?.email_confirmed_at ? data.user : null;
});
export function loginAllowed(userId: string) {
  return rpc<boolean>("rag_login_access", { p_actor: userId });
}
export const currentUser = cache(async () => {
  const user = await verifiedUser();
  return user && (await loginAllowed(user.id)) ? user : null;
});
export async function requireUser() {
  const user = await currentUser();
  if (!user) throw new AppError("unauthorized");
  return user;
}
