import { z } from "zod";
import { sourceTypes } from "./config";
import { models } from "./models";

export const id = z.string().uuid();
export const text = (max: number, min = 1) =>
  z.string().trim().min(min).max(max);
export const webUrl = z
  .string()
  .max(2048)
  .trim()
  .transform((value, ctx) => {
    try {
      const url = new URL(value);
      if (
        !["https:", "http:"].includes(url.protocol) ||
        url.username ||
        url.password
      )
        throw Error();
      return url.href;
    } catch {
      ctx.addIssue({
        code: "custom",
        message: "Enter an HTTP or HTTPS address.",
      });
      return z.NEVER;
    }
  });
export const optionalUrl = z.union([z.literal(""), webUrl]);
export const origin = webUrl.transform((value, ctx) => {
  const parsed = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash ||
    (parsed.protocol !== "https:" && !local)
  ) {
    ctx.addIssue({
      code: "custom",
      message:
        "Use an exact HTTPS origin with no path, query, or fragment. Localhost may use HTTP.",
    });
    return z.NEVER;
  }
  return parsed.origin;
});
export const application = z.object({
  name: text(120, 2),
  website: optionalUrl,
  contact: text(120),
  industry: text(100),
  description: text(1500, 5),
});
export const botConfig = z.object({
  name: text(80),
  instructions: text(5000, 0),
  tone: z.enum(["Direct", "Friendly", "Formal"]),
  greeting: text(400),
  language: z.enum(["Visitor language", "English"]),
  fallback: text(500),
  supportUrl: optionalUrl,
  theme: z.enum(["light", "dark"]),
  position: z.enum(["right", "left"]),
  generationId: id.nullable(),
  embeddingId: id.nullable(),
  threshold: z.number().min(0.15).max(0.95),
  topK: z.number().int().min(1).max(12),
  contextTokens: z.number().int().min(300).max(6000),
  maxOutputTokens: z.number().int().min(64).max(1200),
  hybrid: z.boolean(),
});
export type BotConfig = z.infer<typeof botConfig>;
export function defaultBot(name: string): BotConfig {
  return {
    name,
    instructions: "",
    tone: "Friendly",
    greeting: "Hi! How can I help?",
    language: "Visitor language",
    fallback: "I couldn’t find an answer in the available sources.",
    supportUrl: "",
    theme: "light",
    position: "right",
    generationId: null,
    embeddingId: null,
    threshold: 0.42,
    topK: 5,
    contextTokens: 2800,
    maxOutputTokens: 550,
    hybrid: false,
  };
}
export const refreshHours = z.number().int().min(6).max(720).nullable();
export const sourceInput = z.discriminatedUnion("kind", [
  z.object({
    kind: z.enum(["text", "qa"]),
    title: text(150),
    body: text(100000),
    connectionId: id,
  }),
  z.object({
    kind: z.literal("url"),
    title: text(150),
    url: webUrl,
    connectionId: id,
    refreshHours,
  }),
  z.object({ kind: z.enum(sourceTypes), title: text(150), connectionId: id }),
]);
export const connectionInput = z.object({
  id: id.optional(),
  profile: z
    .string()
    .refine(
      (value) => models.some((model) => model.id === value),
      "Choose a supported model.",
    ),
  label: text(80),
  key: text(4000, 8).refine(
    (key) => new TextEncoder().encode(key).length <= 4000,
  ),
});
export const chatInput = z
  .object({
    message: text(4000),
    sessionId: id.optional(),
    stream: z.boolean().default(false),
    clientReference: text(100).optional(),
  })
  .strict();
export const inviteRole = z.enum(["admin", "editor", "viewer"]);
export const role = z.enum(["owner", "admin", "editor", "viewer"]);
