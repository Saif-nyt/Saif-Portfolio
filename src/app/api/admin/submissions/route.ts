import { NextResponse, type NextRequest } from "next/server";
import { adminError, adminJson, requireAdminApi, safeErrorLog } from "@/server/admin-api";
import { isSubmissionStatus, listSubmissions } from "@/server/inquiries";

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;

  const params = request.nextUrl.searchParams;

  const rawStatus = params.get("status") ?? "all";
  if (rawStatus !== "all" && !isSubmissionStatus(rawStatus)) {
    return adminError(400, "invalid_status", "Unknown submission status filter.");
  }

  const rawSort = params.get("sort") ?? "new";
  if (rawSort !== "new" && rawSort !== "old") {
    return adminError(400, "invalid_sort", 'Sort must be "new" or "old".');
  }

  const parseDate = (value: string | null, endOfDay: boolean): Date | null | "invalid" => {
    if (!value) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "invalid";
    const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
    return Number.isNaN(date.getTime()) ? "invalid" : date;
  };

  const from = parseDate(params.get("from"), false);
  const to = parseDate(params.get("to"), true);
  if (from === "invalid" || to === "invalid") {
    return adminError(400, "invalid_date", "Dates must use the YYYY-MM-DD format.");
  }
  if (from && to && from.getTime() > to.getTime()) {
    return adminError(400, "invalid_date_range", "The start date must be before the end date.");
  }

  const pageRaw = Number.parseInt(params.get("page") ?? "1", 10);
  const limitRaw = Number.parseInt(params.get("limit") ?? "25", 10);
  const page = Number.isFinite(pageRaw) ? Math.min(10000, Math.max(1, pageRaw)) : 1;
  const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(1, limitRaw)) : 25;
  const q = (params.get("q") ?? "").slice(0, 200);

  try {
    const result = await listSubmissions({
      q,
      status: rawStatus === "all" ? "all" : rawStatus,
      from,
      to,
      sort: rawSort,
      page,
      limit,
    });
    return adminJson(result);
  } catch (error) {
    safeErrorLog("admin submissions list failed", error);
    return adminError(503, "storage_unavailable", "Submissions could not be loaded right now.");
  }
}

export async function POST() {
  return NextResponse.json(
    { error: { code: "method_not_allowed", message: "Method not allowed." } },
    { status: 405, headers: { allow: "GET", "cache-control": "no-store" } },
  );
}
