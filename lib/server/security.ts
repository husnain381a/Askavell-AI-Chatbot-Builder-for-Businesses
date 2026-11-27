import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { EncryptCommand, DecryptCommand, KMSClient } from "@aws-sdk/client-kms";
import { z } from "zod";
import { AppError } from "../errors";
import { id } from "../validation";
import { appOrigin, production, secret32, trustedIpHeader } from "./env";
import { runtime } from "./db";

let kms: KMSClient | undefined;
const kmsClient = () =>
  (kms ??= new KMSClient({ region: process.env.AWS_REGION, maxAttempts: 2 }));
const context = (business: string, connection: string, profile: string) => ({
  application: "rag-studio",
  business,
  connection,
  profile,
});
type Cipher =
  | { v: 1; type: "aws-kms"; data: string }
  | { v: 1; type: "local-aes"; data: string; iv: string; tag: string };
export async function seal(
  raw: string,
  business: string,
  connection: string,
  profile: string,
): Promise<Cipher> {
  if (production()) {
    if (!process.env.AWS_KMS_KEY_ID) throw new AppError("not_configured");
    const result = await kmsClient().send(
      new EncryptCommand({
        KeyId: process.env.AWS_KMS_KEY_ID,
        Plaintext: Buffer.from(raw),
        EncryptionContext: context(business, connection, profile),
      }),
      { abortSignal: AbortSignal.timeout(8000) },
    );
    if (!result.CiphertextBlob) throw new AppError("not_configured");
    return {
      v: 1,
      type: "aws-kms",
      data: Buffer.from(result.CiphertextBlob).toString("base64"),
    };
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    secret32("LOCAL_ENCRYPTION_KEY"),
    iv,
  );
  cipher.setAAD(
    Buffer.from(JSON.stringify(context(business, connection, profile))),
  );
  const data = Buffer.concat([cipher.update(raw), cipher.final()]);
  return {
    v: 1,
    type: "local-aes",
    data: data.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}
export async function unseal(
  payload: Cipher,
  business: string,
  connection: string,
  profile: string,
) {
  if (payload.v !== 1) throw new AppError("connection_unavailable");
  if (payload.type === "aws-kms") {
    const result = await kmsClient().send(
      new DecryptCommand({
        CiphertextBlob: Buffer.from(payload.data, "base64"),
        EncryptionContext: context(business, connection, profile),
      }),
      { abortSignal: AbortSignal.timeout(8000) },
    );
    if (!result.Plaintext) throw new AppError("connection_unavailable");
    return Buffer.from(result.Plaintext).toString();
  }
  if (production()) throw new AppError("connection_unavailable");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    secret32("LOCAL_ENCRYPTION_KEY"),
    Buffer.from(payload.iv, "base64"),
  );
  cipher.setAAD(
    Buffer.from(JSON.stringify(context(business, connection, profile))),
  );
  cipher.setAuthTag(Buffer.from(payload.tag, "base64"));
  return Buffer.concat([
    cipher.update(Buffer.from(payload.data, "base64")),
    cipher.final(),
  ]).toString();
}
export type ProtectedKey = Cipher;
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const opaque = (prefix: string) =>
  prefix + randomBytes(32).toString("base64url");
const visitor = z.object({
  botId: id,
  widgetId: id,
  caller: id,
  origin: z.string(),
  epoch: z.number().int(),
  integrationEpoch: z.number().int(),
  expires: z.number().int(),
});
export type Visitor = z.infer<typeof visitor>;
function signature(body: string) {
  return createHmac("sha256", secret32("SESSION_SIGNING_KEY"))
    .update(body)
    .digest();
}
export function signVisitor(value: Visitor) {
  const body = Buffer.from(JSON.stringify(value)).toString("base64url");
  return body + "." + signature(body).toString("base64url");
}
export function readVisitor(value: string) {
  try {
    const [body, token, ...extra] = value.split(".");
    if (!body || !token || extra.length) throw Error();
    const expected = signature(body);
    const actual = Buffer.from(token, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      throw Error();
    const grant = visitor.parse(
      JSON.parse(Buffer.from(body, "base64url").toString()),
    );
    if (grant.expires <= Date.now()) throw Error();
    return grant;
  } catch {
    throw new AppError("unavailable");
  }
}
export function sameOrigin(request: Request) {
  if (request.headers.get("origin") !== appOrigin())
    throw new AppError("forbidden");
}
export function ipKey(request: Request) {
  const configured = trustedIpHeader();
  const raw = configured ? request.headers.get(configured) : null;
  if (production() && !raw) throw new AppError("unavailable");
  return digest(raw?.split(",")[0].trim().slice(0, 100) ?? "local");
}
export type Rate = {
  allowed: boolean;
  remaining: number;
  reset: number;
  limit: number;
};
export async function limit(key: string, limit: number) {
  const result = await runtime<Omit<Rate, "limit">>("rate", { key, limit });
  return { ...result, limit };
}
export function rateHeaders(rate: Rate) {
  return {
    "X-RateLimit-Limit": String(rate.limit),
    "X-RateLimit-Remaining": String(rate.remaining),
    "X-RateLimit-Reset": String(rate.reset),
    ...(!rate.allowed
      ? {
          "Retry-After": String(
            Math.max(1, rate.reset - Math.floor(Date.now() / 1000)),
          ),
        }
      : {}),
  };
}
