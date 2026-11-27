import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { id, origin } from "@/lib/validation";
import { fail, json, parseJson, validate } from "@/lib/server/http";
import {
  ipKey,
  limit,
  rateHeaders,
  sameOrigin,
  signVisitor,
} from "@/lib/server/security";
import { widgetInfo } from "@/lib/server/widget";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const rate = await limit("widget:ip:" + ipKey(request), 40);
    if (!rate.allowed)
      return fail(
        new AppError("limited"),
        randomUUID(),
        rateHeaders(rate),
        true,
      );
    const body = validate(
      z.object({ widgetId: id, parentOrigin: origin }),
      await parseJson(request, 2000),
    );
    const widget = await widgetInfo(body.widgetId);
    if (!widget.origins.includes(body.parentOrigin))
      throw new AppError("unavailable");
    const widgetRate = await limit("widget:issue:" + widget.botId, 90);
    if (!widgetRate.allowed)
      return fail(
        new AppError("limited"),
        randomUUID(),
        rateHeaders(widgetRate),
        true,
      );
    const caller = randomUUID();
    const expires = Date.now() + 15 * 60_000;
    const token = signVisitor({
      botId: widget.botId,
      widgetId: body.widgetId,
      caller,
      origin: body.parentOrigin,
      epoch: widget.epoch,
      integrationEpoch: widget.integrationEpoch,
      expires,
    });
    return json({ token, expires });
  } catch (error) {
    return fail(error, randomUUID(), {}, true);
  }
}
