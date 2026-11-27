import { z } from "zod";
import { AppError, safeError } from "../errors";

export async function parseJson(request: Request, max = 16_384) {
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    throw new AppError("invalid_request");
  if (Number(request.headers.get("content-length")) > max)
    throw new AppError("size_limit");
  const reader = request.body?.getReader();
  if (!reader) throw new AppError("invalid_request");
  const pieces: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw new AppError("size_limit");
      }
      pieces.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(Buffer.concat(pieces).toString()) as unknown;
  } catch {
    throw new AppError("invalid_request");
  }
}
export function validate<T>(schema: z.ZodType<T>, input: unknown) {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new AppError(
      "invalid_request",
      result.error.issues
        .map((issue) => {
          const path = issue.path.join(".");
          return (path ? path + " — " : "") + issue.message;
        })
        .join(" "),
    );
  return result.data;
}
export function json(data: unknown, status = 200, headers: HeadersInit = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...Object.fromEntries(new Headers(headers)),
    },
  });
}
export function fail(
  error: unknown,
  requestId: string,
  headers: HeadersInit = {},
  publicRoute = false,
) {
  const safe = safeError(error);
  const unauthorized =
    publicRoute &&
    [
      "forbidden",
      "unavailable",
      "models_required",
      "approval_required",
      "unauthorized",
    ].includes(safe.code);
  const code = unauthorized ? "unavailable" : safe.code;
  const status = unauthorized ? 404 : safe.status;
  const message = publicRoute ? new AppError(code).message : safe.message;
  return json({ error: { code, message }, requestId }, status, {
    ...Object.fromEntries(new Headers(headers)),
    "X-Request-Id": requestId,
  });
}
