import { randomUUID } from "node:crypto";
import { z } from "zod";
import { chatInput, id } from "@/lib/validation";
import { requireUser } from "@/lib/server/auth";
import { chatResponse } from "@/lib/server/chat";
import { runtime as rpc } from "@/lib/server/db";
import { fail, json, parseJson, validate } from "@/lib/server/http";
import { sameOrigin } from "@/lib/server/security";

export const runtime = "nodejs";
const mode = z.object({
  businessId: id,
  botId: id,
  live: z.boolean(),
  visitorOnly: z.boolean(),
  debug: z.boolean().default(false),
});
const schema = mode.extend({ input: chatInput });
const feedback = mode.extend({
  requestId: id,
  value: z.union([z.literal(1), z.literal(-1)]),
});
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    const { input, debug, businessId, botId, live, visitorOnly } = validate(
      schema,
      await parseJson(request),
    );
    return chatResponse(
      request,
      {
        channel: "playground",
        actor: user.id,
        businessId,
        botId,
        live,
        visitorOnly,
        caller: [
          "user",
          user.id,
          businessId,
          live ? "live" : "draft",
          visitorOnly ? "visitor" : "private",
        ].join(":"),
      },
      input,
      debug,
    );
  } catch (error) {
    return fail(error, randomUUID());
  }
}
export async function PATCH(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    const data = validate(feedback, await parseJson(request));
    const resolved = await rpc<{
      releaseId: string | null;
      epoch: number;
      integrationEpoch: number;
      draftFingerprint: string;
    }>("resolve", {
      ...data,
      channel: "playground",
      actor: user.id,
    });
    await rpc("feedback", {
      ...data,
      channel: "playground",
      actor: user.id,
      releaseId: resolved.releaseId,
      resolvedEpoch: resolved.epoch,
      resolvedIntegrationEpoch: resolved.integrationEpoch,
      draftFingerprint: resolved.draftFingerprint,
    });
    return json({ saved: true });
  } catch (error) {
    return fail(error, randomUUID());
  }
}
