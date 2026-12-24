import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { getAdminSession, isSameOriginRequest, type AdminSession } from "./admin-auth";

export function adminJson(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): NextResponse {
  return NextResponse.json(body, {
    status: init.status,
    headers: { "cache-control": "no-store", ...(init.headers ?? {}) },
  });
}

export function adminError(status: number, code: string, message: string): NextResponse {
  return adminJson({ error: { code, message } }, { status });
}

export async function requireAdminApi(
  request: NextRequest,
  options: { mutating?: boolean } = {},
): Promise<{ session: AdminSession } | { response: NextResponse }> {
  if (options.mutating && !isSameOriginRequest(request)) {
    return { response: adminError(403, "forbidden", "Cross-site admin requests are not allowed.") };
  }
  const session = await getAdminSession();
  if (!session) {
    return { response: adminError(401, "unauthorized", "Admin authentication required.") };
  }
  return { session };
}

export function safeErrorLog(context: string, error: unknown): void {
  // Never log submission bodies, emails or credentials — only the error type.
  console.error(context, {
    errorName: error instanceof Error ? error.name : typeof error,
  });
}
