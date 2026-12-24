import { NextResponse, type NextRequest } from "next/server";
import { adminError, adminJson, requireAdminApi, safeErrorLog } from "@/server/admin-api";
import {
  deleteSubmission,
  getSubmission,
  isSubmissionStatus,
  updateSubmissionStatus,
} from "@/server/inquiries";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;

  try {
    const { id } = await params;
    const submission = await getSubmission(id);
    if (!submission) {
      return adminError(404, "not_found", "Submission not found.");
    }
    return adminJson({ submission });
  } catch (error) {
    safeErrorLog("admin submission read failed", error);
    return adminError(503, "storage_unavailable", "The submission could not be loaded right now.");
  }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  const auth = await requireAdminApi(request, { mutating: true });
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return adminError(400, "invalid_json", "Request body must be valid JSON.");
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return adminError(400, "invalid_body", "A JSON object with a status is required.");
  }
  const status = (body as Record<string, unknown>).status;
  if (!isSubmissionStatus(status)) {
    return adminError(400, "invalid_status", "Status must be new, read, replied or archived.");
  }

  try {
    const { id } = await params;
    const submission = await updateSubmissionStatus(id, status);
    if (!submission) {
      return adminError(404, "not_found", "Submission not found.");
    }
    return adminJson({ submission });
  } catch (error) {
    safeErrorLog("admin submission update failed", error);
    return adminError(503, "storage_unavailable", "The status could not be updated right now.");
  }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const auth = await requireAdminApi(request, { mutating: true });
  if ("response" in auth) return auth.response;

  try {
    const { id } = await params;
    const deleted = await deleteSubmission(id);
    if (!deleted) {
      return adminError(404, "not_found", "Submission not found.");
    }
    return new NextResponse(null, { status: 204, headers: { "cache-control": "no-store" } });
  } catch (error) {
    safeErrorLog("admin submission delete failed", error);
    return adminError(503, "storage_unavailable", "The submission could not be deleted right now.");
  }
}

export async function PUT() {
  return NextResponse.json(
    { error: { code: "method_not_allowed", message: "Method not allowed." } },
    { status: 405, headers: { allow: "GET, PATCH, DELETE", "cache-control": "no-store" } },
  );
}
