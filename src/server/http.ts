import { z } from "zod";
import { ApiError, badRequest } from "./errors";

/** Read a request body that must be a JSON object. */
export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw badRequest("INVALID_JSON", "Request body must be valid JSON.");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw badRequest("INVALID_INPUT", "Request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

/** Parse with a Zod schema, turning the first issue into a 400 ApiError. */
export function parseWithSchema<T>(schema: z.ZodType<T>, body: unknown, fallbackMessage: string): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path.length ? `${issue.path.join(".")}: ` : "";
    throw badRequest("INVALID_INPUT", issue ? `${path}${issue.message}` : fallbackMessage);
  }
  return result.data;
}

/** Every API error leaves as { error: { code, message } }. */
export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json(
      { error: { code: error.code, message: error.message } },
      { status: error.status },
    );
  }

  console.error("Unexpected API error:", error);
  return Response.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong on our side. Please try again.",
      },
    },
    { status: 500 },
  );
}
