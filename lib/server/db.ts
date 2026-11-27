import { createClient } from "@supabase/supabase-js";
import type { Database } from "../database.generated";
import { AppError } from "../errors";
import { platformConfig } from "./env";

let client: ReturnType<typeof createClient<Database>> | undefined;
export function db() {
  const { url, service } = platformConfig();
  client ??= createClient<Database>(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          cache: "no-store",
          signal: init?.signal
            ? AbortSignal.any([init.signal, AbortSignal.timeout(20_000)])
            : AbortSignal.timeout(20_000),
        }),
    },
  });
  return client;
}
export function databaseError(error: { message: string; code?: string }) {
  return new AppError(
    error.code === "42501" &&
      error.message !== "approval_required" &&
      error.message !== "verified_user_required"
      ? "forbidden"
      : error.message,
  );
}
export async function rpc<T = unknown>(
  name: keyof Database["public"]["Functions"],
  args: Record<string, unknown>,
) {
  // Each caller supplies its validated JSON payload. Supabase infers the SQL column shapes from the generated schema.
  const { data, error } = await db().rpc(name, args as never);
  if (error) throw databaseError(error);
  return data as T;
}
export function workspace<T = unknown>(
  actor: string,
  business: string | null,
  action: string,
  data: Record<string, unknown> = {},
) {
  return rpc<T>("rag_workspace", {
    p_actor: actor,
    p_business: business,
    p_action: action,
    p_data: data,
  });
}
export function runtime<T = unknown>(
  action: string,
  data: Record<string, unknown>,
) {
  return rpc<T>("rag_runtime", { p_action: action, p_data: data });
}
