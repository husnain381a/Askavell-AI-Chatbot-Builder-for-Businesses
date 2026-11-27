import { AppError } from "../errors";

export function authConfigured() {
  return Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY,
  );
}
export function serviceConfigured() {
  return authConfigured() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}
export function appOrigin() {
  const vercelHost = process.env.VERCEL_ENV === "production"
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
    : process.env.VERCEL_URL;
  return new URL(process.env.APP_ORIGIN || (vercelHost ? `https://${vercelHost}` : "http://localhost:3000")).origin;
}
export function trustedIpHeader() {
  return process.env.TRUSTED_IP_HEADER || (process.env.VERCEL === "1" ? "x-vercel-forwarded-for" : undefined);
}
export function production() {
  return (
    process.env.RAG_ENV === "production" ||
    (process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "development") ||
    appOrigin().startsWith("https:") ||
    (serviceConfigured() &&
      process.env.NODE_ENV === "production" &&
      process.env.RAG_ENV !== "development")
  );
}
export function platformConfig() {
  const {
    SUPABASE_URL: url,
    SUPABASE_PUBLISHABLE_KEY: publishable,
    SUPABASE_SERVICE_ROLE_KEY: service,
  } = process.env;
  if (!url || !publishable || !service) throw new AppError("not_configured");
  return { url, publishable, service };
}
export function secret32(name: string) {
  const key = Buffer.from(process.env[name] ?? "", "base64");
  if (key.length !== 32) throw new AppError("not_configured");
  return key;
}
export function checkRuntime() {
  platformConfig();
  secret32("SESSION_SIGNING_KEY");
  if (production()) {
    if (
      !appOrigin().startsWith("https:") ||
      !process.env.AWS_KMS_KEY_ID ||
      !process.env.AWS_REGION ||
      !trustedIpHeader()
    )
      throw new AppError("not_configured");
  } else {
    secret32("LOCAL_ENCRYPTION_KEY");
  }
}
