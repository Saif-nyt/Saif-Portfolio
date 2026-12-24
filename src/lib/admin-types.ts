export const SUBMISSION_STATUSES = ["new", "read", "replied", "archived"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export interface AdminSubmission {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  additionalFields: Record<string, unknown>;
  source: string;
  sourcePage: string | null;
  status: SubmissionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SubmissionStats {
  total: number;
  new: number;
  read: number;
  replied: number;
  archived: number;
  today: number;
  thisMonth: number;
}

export interface SubmissionsMeta {
  page: number;
  limit: number;
  total: number;
  pages: number;
  hasMore: boolean;
}

export interface ListSubmissionsResponse {
  items: AdminSubmission[];
  meta: SubmissionsMeta;
}

export const STATUS_LABELS: Record<SubmissionStatus, string> = {
  new: "New",
  read: "Read",
  replied: "Replied",
  archived: "Archived",
};

const FIELD_LABELS: Record<string, string> = {
  company: "Company or website",
  service: "Service required",
  budget: "Budget",
  timeline: "Timeline",
  phone: "Phone",
  sourcePage: "Source page",
  website: "Website",
  inquiryType: "Inquiry type",
};

const SOURCE_LABELS: Record<string, string> = {
  "portfolio-contact-form": "Contact form",
  "contact-form": "Contact form",
};

export function isSubmissionStatus(value: unknown): value is SubmissionStatus {
  return typeof value === "string" && (SUBMISSION_STATUSES as readonly string[]).includes(value);
}

export function fieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const spaced = key
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key;
}

export function formatFieldValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") return value.trim() ? value : "—";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "—";
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    return value.map((item) => formatFieldValue(item)).join(", ");
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return "Unavailable";
    }
  }
  return String(value);
}

export function sourceLabel(source: string): string {
  if (SOURCE_LABELS[source]) return SOURCE_LABELS[source];
  const cleaned = source.replace(/[_-]+/g, " ").trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : "Website form";
}

/** Deterministic UTC timestamp formatting shared by server and client. */
export function formatAdminDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  try {
    return (
      new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "UTC",
      }).format(date) + " UTC"
    );
  } catch {
    return date.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  }
}

export function formatAdminDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return iso.slice(0, 10);
  }
}

export function safeAdminNextPath(value: string | null | undefined): string {
  if (!value || value.length > 200) return "/admin";
  if (!value.startsWith("/admin")) return "/admin";
  if (value.startsWith("//") || value.includes("\\")) return "/admin";
  if (value.startsWith("/admin/login")) return "/admin";
  return value;
}
