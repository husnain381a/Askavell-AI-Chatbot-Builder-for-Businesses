import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import {
  application,
  botConfig,
  connectionInput,
  defaultBot,
  id,
  inviteRole,
  origin,
  refreshHours,
  role,
  sourceInput,
  text,
  webUrl,
} from "@/lib/validation";
import { requireUser, verifiedUser } from "@/lib/server/auth";
import { db, workspace } from "@/lib/server/db";
import { appOrigin, checkRuntime, platformConfig } from "@/lib/server/env";
import { fail, json, parseJson, validate } from "@/lib/server/http";
import { getSitemap } from "@/lib/server/public-web";
import { requireModel, testKey } from "@/lib/server/providers";
import { digest, limit, opaque, sameOrigin, seal } from "@/lib/server/security";

export const runtime = "nodejs";
const target = z.object({ id });
const botName = z.object({ name: text(80) });
const mode = z.object({ mode: z.enum(["test", "save"]).default("save") });
const schemas = {
  apply: application,
  application_update: application,
  accept: z.object({ token: z.string().regex(/^inv_[A-Za-z0-9_-]{43}$/) }),
  delete_account: z.object({ confirm: z.literal("DELETE") }),
  connection_save: connectionInput.extend(mode.shape),
  connection_revoke: target,
  source_create: sourceInput,
  source_upload_confirm: target,
  source_refresh: target.extend({ connectionId: id.optional() }),
  source_edit: target.extend({
    title: text(150),
    exposure: z.enum(["internal", "visitor"]),
    refreshHours,
  }),
  source_preview: target,
  source_archive: target,
  source_delete: target,
  sitemap: z.object({ url: webUrl }),
  sitemap_import: z.object({
    url: webUrl,
    selected: z.array(webUrl).min(1).max(50),
    connectionId: id,
  }),
  bot_create: botName,
  bot_duplicate: botName.extend({ id }),
  bot_save: target.extend({
    config: botConfig,
    sourceIds: z.array(id).max(100),
  }),
  bot_refresh: target,
  integration_save: target.extend({
    origins: z.array(origin).max(20),
    scheduledPublish: z.boolean(),
  }),
  publish: target,
  unpublish: target,
  rollback: target.extend({ releaseId: id }),
  key_create: target.extend({
    label: text(80),
    scope: z.enum(["visitor", "private"]),
  }),
  key_revoke: target.extend({ keyId: id }),
  key_rotate: target.extend({ keyId: id }),
  team_invite: z.object({ email: z.email().max(180), role: inviteRole }),
  team_update: target.extend({ role: role.nullable() }),
  settings: application.extend({
    sessionHours: z.number().int().min(1).max(168),
    retainHistory: z.boolean(),
  }),
};
const envelope = z.object({
  action: z.enum(
    Object.keys(schemas) as [keyof typeof schemas, ...(keyof typeof schemas)[]],
  ),
  businessId: id.nullable(),
  data: z.unknown(),
});

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    checkRuntime();
    const { action, businessId, data } = validate(
      envelope,
      await parseJson(request, 420_000),
    );
    const user =
      action === "accept" ? await verifiedUser() : await requireUser();
    if (!user) throw new AppError("unauthorized");
    const allowed = await limit("workspace:" + user.id, 100);
    if (!allowed.allowed) throw new AppError("limited");
    const send = <T>(operation: string, payload: Record<string, unknown>) =>
      workspace<T>(user.id, businessId, operation, payload);
    if (!businessId && !["apply", "accept", "delete_account"].includes(action))
      throw new AppError("invalid_request");
    switch (action) {
      case "accept": {
        const value = validate(schemas.accept, data);
        return json(await send(action, { digest: digest(value.token) }));
      }
      case "connection_save": {
        const { mode, id, profile, label, key } = validate(
          schemas.connection_save,
          data,
        );
        await send("authorize_provider", {});
        if (!(await limit("provider-test:" + businessId, 8)).allowed)
          throw new AppError("limited");
        await testKey(
          requireModel(profile),
          key,
          AbortSignal.any([request.signal, AbortSignal.timeout(28_000)]),
        );
        if (mode === "test") return json({ verified: true });
        if (!businessId) throw new AppError("invalid_request");
        const newId = id ?? randomUUID();
        const payload = await seal(key, businessId, newId, profile);
        return json(
          await send(action, {
            id,
            newId,
            profile,
            label,
            masked: "•••• " + key.slice(-4),
            payload,
          }),
        );
      }
      case "source_create": {
        const value = validate(sourceInput, data);
        const result = await send<{ id: string; path: string | null }>(
          action,
          value,
        );
        if (!result.path) return json(result);
        const { data: grant, error } = await db()
          .storage.from("rag-sources")
          .createSignedUploadUrl(result.path, { upsert: false });
        if (error || !grant) throw new AppError("upload_failed");
        return json({
          id: result.id,
          uploadUrl: grant.signedUrl,
          publishable: platformConfig().publishable,
        });
      }
      case "sitemap":
      case "sitemap_import": {
        if (!businessId) throw new AppError("invalid_request");
        await send("authorize_knowledge", {});
        if (!(await limit("sitemap:" + businessId, 5)).allowed)
          throw new AppError("limited");
        const value = validate(schemas[action], data);
        const urls = await getSitemap(
          value.url,
          AbortSignal.any([request.signal, AbortSignal.timeout(35_000)]),
        );
        if (action === "sitemap") return json({ urls });
        const desired = validate(schemas.sitemap_import, data);
        const selected = [...new Set(desired.selected)];
        if (selected.some((url) => !urls.includes(url)))
          throw new AppError("url_blocked");
        return json(
          await send("sitemap_import", {
            selected,
            connectionId: desired.connectionId,
          }),
        );
      }
      case "bot_create": {
        const { name } = validate(botName, data);
        return json(await send(action, { name, config: defaultBot(name) }));
      }
      case "integration_save": {
        const value = validate(schemas.integration_save, data);
        return json(
          await send(action, {
            ...value,
            origins: [...new Set(value.origins)],
          }),
        );
      }
      case "key_create":
      case "key_rotate": {
        const value = validate<Record<string, unknown>>(schemas[action], data);
        const key = opaque("rag_");
        const result = await send<{ id: string }>(action, {
          ...value,
          digest: digest(key),
          masked: "rag_••••" + key.slice(-5),
        });
        return json({ ...result, key });
      }
      case "team_invite": {
        const value = validate(schemas.team_invite, data);
        const token = opaque("inv_");
        await send(action, { ...value, digest: digest(token) });
        return json({ link: appOrigin() + "/invite#" + token });
      }
      default:
        return json(
          await send(
            action,
            validate<Record<string, unknown>>(schemas[action], data),
          ),
        );
    }
  } catch (error) {
    return fail(error, randomUUID());
  }
}
