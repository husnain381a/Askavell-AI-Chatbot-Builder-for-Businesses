export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { checkRuntime, production, serviceConfigured } =
    await import("./lib/server/env");
  if (
    production() &&
    (process.env.RAG_ENV === "production" || serviceConfigured())
  )
    checkRuntime();
}
