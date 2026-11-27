import { randomUUID } from "node:crypto";
import { AppError } from "@/lib/errors";
import { chatInput, id } from "@/lib/validation";
import { chatResponse } from "@/lib/server/chat";
import { fail, parseJson, validate } from "@/lib/server/http";
import { digest, ipKey, limit, rateHeaders } from "@/lib/server/security";

export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ botId: string }> },
) {
  try {
    const rate = await limit("api:ip:" + ipKey(request), 150);
    if (!rate.allowed)
      return fail(
        new AppError("limited"),
        randomUUID(),
        rateHeaders(rate),
        true,
      );
    const botId = id.safeParse((await params).botId);
    const key = /^Bearer (rag_[A-Za-z0-9_-]{43})$/.exec(
      request.headers.get("authorization") ?? "",
    )?.[1];
    if (!botId.success || !key) throw new AppError("unavailable");
    return chatResponse(
      request,
      { channel: "api", botId: botId.data, digest: digest(key) },
      validate(chatInput, await parseJson(request)),
    );
  } catch (error) {
    return fail(error, randomUUID(), {}, true);
  }
}
