import { z } from "zod";
import { AppError } from "./workflow";

function json(data: unknown, status: number) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function respond(run: () => Promise<unknown>, status = 200) {
  try {
    return json({ data: await run() }, status);
  } catch (error) {
    if (error instanceof AppError) {
      return json({ error: { code: error.code, message: error.message } }, error.status);
    }
    if (error instanceof z.ZodError) {
      return json({ error: {
        code: "VALIDATION_ERROR",
        message: "Check the highlighted fields and try again.",
        fields: error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
      } }, 422);
    }
    console.error("Request Desk API failure", error instanceof Error ? error.message : "Unknown failure");
    return json({ error: { code: "INTERNAL_ERROR", message: "The request could not be completed. Try again shortly." } }, 500);
  }
}

export async function parseBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    throw new AppError(403, "CROSS_SITE_REQUEST", "Open the dashboard to make this change.");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new AppError(415, "UNSUPPORTED_MEDIA_TYPE", "Send an application/json request body.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new AppError(400, "MALFORMED_JSON", "Send a valid JSON body.");
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 24_576) {
      await reader.cancel();
      throw new AppError(413, "BODY_TOO_LARGE", "The request body exceeds 24 KB.");
    }
    text += decoder.decode(value, { stream: true });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(text + decoder.decode());
  } catch {
    throw new AppError(400, "MALFORMED_JSON", "Send a valid JSON body.");
  }
  return schema.parse(payload);
}
