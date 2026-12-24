import "server-only";
import { createHash } from "node:crypto";
import { ObjectId, type Db, type Document } from "mongodb";
import type { ContactValues } from "@/lib/contact";
import {
  isSubmissionStatus,
  SUBMISSION_STATUSES,
  type AdminSubmission,
  type SubmissionStats,
  type SubmissionStatus,
} from "@/lib/admin-types";
import { getMongoDb } from "./mongodb";

/**
 * Contact-form / inquiry persistence for the portfolio and its admin inbox.
 *
 * Canonical document shape (new submissions):
 *   _id, name, email, phone, subject, message, additionalFields,
 *   source, sourcePage, status, createdAt, updatedAt, dedupeKey
 *
 * Earlier contact-form documents stored company/service/budget/timeline/
 * description at the top level with status "new". `normalizeSubmission` maps
 * both shapes and preserves every extra field under `additionalFields`, so no
 * submitted information is discarded.
 */

export const INQUIRY_COLLECTION = "contact_inquiries";

export { isSubmissionStatus };
export type { AdminSubmission, SubmissionStats, SubmissionStatus };
export { SUBMISSION_STATUSES };

export interface ListSubmissionsParams {
  q?: string;
  status?: SubmissionStatus | "all";
  from?: Date | null;
  to?: Date | null;
  sort?: "new" | "old";
  page?: number;
  limit?: number;
}

export interface ListSubmissionsResult {
  items: AdminSubmission[];
  meta: {
    page: number;
    limit: number;
    total: number;
    pages: number;
    hasMore: boolean;
  };
}

const RESERVED_KEYS = new Set([
  "_id",
  "name",
  "email",
  "phone",
  "subject",
  "message",
  "description",
  "additionalFields",
  "source",
  "sourcePage",
  "status",
  "createdAt",
  "updatedAt",
  "dedupeKey",
  "meta",
  "__v",
]);

const globalForIndexes = globalThis as typeof globalThis & {
  adminInquiryIndexes?: Promise<void>;
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function toDisplayValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && value !== null && "_bsontype" in value) {
    return String(value);
  }
  if (Array.isArray(value)) return value.map(toDisplayValue);
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = toDisplayValue(item);
    return out;
  }
  return value;
}

function toIso(value: unknown, fallback: Date): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return fallback.toISOString();
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Normalises legacy and current inquiry documents into one safe, serialisable
 * shape for the admin UI. Unknown top-level fields are preserved.
 */
export function normalizeSubmission(doc: Document): AdminSubmission {
  const raw = doc as Record<string, unknown>;
  const created = new Date();
  const createdAt = toIso(raw.createdAt, created);
  const updatedAt = toIso(raw.updatedAt, new Date(createdAt));

  const additional: Record<string, unknown> = {};
  if (isRecord(raw.additionalFields)) {
    for (const [key, value] of Object.entries(raw.additionalFields)) {
      if (key === "phone" || key === "sourcePage") continue;
      if (value === undefined) continue;
      additional[key] = toDisplayValue(value);
    }
  }

  // Legacy contact-form fields stored at the top level.
  for (const legacyKey of ["company", "service", "budget", "timeline"]) {
    if (raw[legacyKey] !== undefined && !(legacyKey in additional)) {
      const value = toDisplayValue(raw[legacyKey]);
      if (value !== "") additional[legacyKey] = value;
    }
  }

  // Preserve any future form fields the dashboard does not know about.
  for (const [key, value] of Object.entries(raw)) {
    if (RESERVED_KEYS.has(key) || value === undefined) continue;
    if (!(key in additional)) additional[key] = toDisplayValue(value);
  }

  const rawExtra = isRecord(raw.additionalFields) ? raw.additionalFields : {};
  const phone =
    cleanString(raw.phone) || cleanString(rawExtra.phone) || cleanString(additional.phone) || null;
  if ("phone" in additional) delete additional.phone;

  const sourcePage =
    cleanString(raw.sourcePage) ||
    cleanString(rawExtra.sourcePage) ||
    cleanString(additional.sourcePage) ||
    null;
  if ("sourcePage" in additional) delete additional.sourcePage;

  const legacySubject = cleanString(raw.service);
  const legacyMessage = cleanString(raw.description);
  const status: SubmissionStatus = isSubmissionStatus(raw.status) ? raw.status : "new";

  return {
    id: raw._id ? String(raw._id) : "",
    name: cleanString(raw.name) || "Unknown sender",
    email: cleanString(raw.email),
    phone,
    subject: cleanString(raw.subject) || legacySubject || "Project inquiry",
    message: cleanString(raw.message) || legacyMessage,
    additionalFields: additional,
    source: cleanString(raw.source) || "portfolio-contact-form",
    sourcePage,
    status,
    createdAt,
    updatedAt,
  };
}

async function ensureInquiryIndexes(db: Db): Promise<void> {
  if (!globalForIndexes.adminInquiryIndexes) {
    const promise = (async () => {
      const coll = db.collection(INQUIRY_COLLECTION);
      await Promise.all([
        coll.createIndex({ createdAt: -1 }, { name: "createdAt_desc" }),
        coll.createIndex({ status: 1, createdAt: -1 }, { name: "status_createdAt" }),
        coll.createIndex({ dedupeKey: 1, createdAt: -1 }, { name: "dedupe_recent" }),
      ]);
    })();
    globalForIndexes.adminInquiryIndexes = promise;
    void promise.catch(() => {
      if (globalForIndexes.adminInquiryIndexes === promise) {
        delete globalForIndexes.adminInquiryIndexes;
      }
    });
  }
  await globalForIndexes.adminInquiryIndexes;
}

export interface StoreInquiryMeta {
  sourcePage?: string;
  source?: string;
}

export interface StoreInquiryResult {
  id: string;
  duplicate: boolean;
}

function dedupeKeyFor(email: string, message: string): string {
  return createHash("sha256")
    .update(`${email.trim().toLowerCase()}\n${message.trim().replace(/\s+/g, " ").toLowerCase()}`)
    .digest("hex");
}

/**
 * Persists a validated contact-form submission. A repeat of the same
 * email + message within five minutes is treated as an idempotent duplicate
 * (no second record is created).
 */
export async function storeContactInquiry(
  values: ContactValues,
  meta: StoreInquiryMeta = {},
): Promise<StoreInquiryResult> {
  const db = await getMongoDb();
  await ensureInquiryIndexes(db);
  const coll = db.collection(INQUIRY_COLLECTION);
  const now = new Date();
  const dedupeKey = dedupeKeyFor(values.email, values.description);

  const duplicateWindowStart = new Date(now.getTime() - 5 * 60 * 1000);
  const existing = await coll.findOne<{ _id: ObjectId }>(
    { dedupeKey, createdAt: { $gte: duplicateWindowStart } },
    { projection: { _id: 1 }, sort: { createdAt: -1 } },
  );
  if (existing?._id) {
    return { id: existing._id.toString(), duplicate: true };
  }

  const sourcePage = meta.sourcePage || "/contact";
  const additionalFields: Record<string, string> = {
    company: values.company || "",
    service: values.service || "",
    budget: values.budget || "",
    timeline: values.timeline || "",
  };

  const doc = {
    name: values.name,
    email: values.email,
    phone: null,
    subject: values.service || "Project inquiry",
    message: values.description,
    additionalFields,
    source: meta.source || "portfolio-contact-form",
    sourcePage,
    status: "new" as const,
    createdAt: now,
    updatedAt: now,
    dedupeKey,
  };

  const result = await coll.insertOne(doc);
  return { id: result.insertedId.toString(), duplicate: false };
}

function buildSearchClause(q: string | undefined): Document[] {
  const input = (q ?? "").trim().slice(0, 200);
  if (!input) return [];
  const tokens = input
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
  return tokens.map((token) => {
    const rx = new RegExp(escapeRegex(token), "i");
    return {
      $or: [{ name: rx }, { email: rx }, { subject: rx }, { message: rx }, { description: rx }],
    };
  });
}

function buildFilter(params: ListSubmissionsParams): Document {
  const clauses: Document[] = [];
  if (params.status && params.status !== "all") {
    if (params.status === "new") {
      clauses.push({ $or: [{ status: "new" }, { status: { $exists: false } }] });
    } else {
      clauses.push({ status: params.status });
    }
  }
  if (params.from || params.to) {
    const range: Record<string, Date> = {};
    if (params.from) range.$gte = params.from;
    if (params.to) range.$lte = params.to;
    clauses.push({ createdAt: range });
  }
  clauses.push(...buildSearchClause(params.q));
  if (clauses.length === 0) return {};
  if (clauses.length === 1) return clauses[0];
  return { $and: clauses };
}

export async function listSubmissions(
  params: ListSubmissionsParams = {},
): Promise<ListSubmissionsResult> {
  const db = await getMongoDb();
  await ensureInquiryIndexes(db);
  const coll = db.collection(INQUIRY_COLLECTION);

  const limit = Math.min(100, Math.max(1, Math.trunc(params.limit ?? 25)));
  const requestedPage = Math.max(1, Math.trunc(params.page ?? 1));
  const sortDir = params.sort === "old" ? 1 : -1;
  const filter = buildFilter(params);

  const total = await coll.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, pages);

  const docs = await coll
    .find(filter)
    .sort({ createdAt: sortDir, _id: sortDir })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  return {
    items: docs.map((doc) => normalizeSubmission(doc)),
    meta: { page, limit, total, pages, hasMore: page < pages },
  };
}

export async function getSubmission(id: string): Promise<AdminSubmission | null> {
  if (!ObjectId.isValid(id) || !/^[a-f0-9]{24}$/i.test(id)) return null;
  const db = await getMongoDb();
  const doc = await db.collection(INQUIRY_COLLECTION).findOne({ _id: new ObjectId(id) });
  return doc ? normalizeSubmission(doc) : null;
}

export async function updateSubmissionStatus(
  id: string,
  status: SubmissionStatus,
): Promise<AdminSubmission | null> {
  if (!ObjectId.isValid(id) || !/^[a-f0-9]{24}$/i.test(id)) return null;
  const db = await getMongoDb();
  const updated = await db
    .collection(INQUIRY_COLLECTION)
    .findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { status, updatedAt: new Date() } },
      { returnDocument: "after" },
    );
  return updated ? normalizeSubmission(updated) : null;
}

export async function deleteSubmission(id: string): Promise<boolean> {
  if (!ObjectId.isValid(id) || !/^[a-f0-9]{24}$/i.test(id)) return false;
  const db = await getMongoDb();
  const result = await db.collection(INQUIRY_COLLECTION).deleteOne({ _id: new ObjectId(id) });
  return result.deletedCount === 1;
}

export async function getSubmissionStats(): Promise<SubmissionStats> {
  const db = await getMongoDb();
  await ensureInquiryIndexes(db);
  const coll = db.collection(INQUIRY_COLLECTION);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [total, newCount, read, replied, archived, today, thisMonth] = await Promise.all([
    coll.countDocuments({}),
    coll.countDocuments({ $or: [{ status: "new" }, { status: { $exists: false } }] }),
    coll.countDocuments({ status: "read" }),
    coll.countDocuments({ status: "replied" }),
    coll.countDocuments({ status: "archived" }),
    coll.countDocuments({ createdAt: { $gte: startOfToday } }),
    coll.countDocuments({ createdAt: { $gte: startOfMonth } }),
  ]);

  return { total, new: newCount, read, replied, archived, today, thisMonth };
}
