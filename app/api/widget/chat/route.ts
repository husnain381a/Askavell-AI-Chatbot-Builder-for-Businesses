import { randomUUID } from "node:crypto";
import { AppError } from "@/lib/errors";
import { chatInput } from "@/lib/validation";
import { chatResponse } from "@/lib/server/chat";
import { fail, parseJson, validate } from "@/lib/server/http";
import { readVisitor, sameOrigin } from "@/lib/server/security";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const token = /^Bearer ([A-Za-z0-9_.-]{50,2000})$/.exec(
      request.headers.get("authorization") ?? "",
    )?.[1];
    if (!token) throw new AppError("unavailable");
    const grant = readVisitor(token);
    return chatResponse(
      request,
      { ...grant, channel: "widget", caller: "widget:" + grant.caller },
      validate(chatInput, await parseJson(request)),
    );
  } catch (error) {
    return fail(error, randomUUID(), {}, true);
  }
}
