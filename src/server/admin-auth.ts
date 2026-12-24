import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers, cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import type { Db, ObjectId } from "mongodb";
import { getMongoDb, isMongoConfigured } from "./mongodb";

/**
 * Private admin authentication.
 *
 * - Admin identity: ADMIN_EMAIL (defaults to saifulislamnyt@gmail.com).
 * - Password: bcrypt hash from ADMIN_PASSWORD_HASH or a provisioned document
 *   in `admin_users` (scripts/admin/provision.mjs). Plain passwords are never
 *   stored in MongoDB or shipped to the browser.
 * - Sessions: random 256-bit token in an HttpOnly, SameSite=Lax, Secure (on
 *   HTTPS) cookie; only its SHA-256 hash is stored in `admin_sessions`.
 * - Brute-force protection: persistent per-IP and per-email attempt counters
 *   with progressive lockouts (5 failures → 15 min, 10 → 60 min).
 */

export const ADMIN_SESSION_COOKIE = "saif_admin_session";
const DEFAULT_ADMIN_EMAIL = "saifulislamnyt@gmail.com";
const SESSION_DAYS = Math.min(
  30,
  Math.max(1, Number.parseInt(process.env.ADMIN_SESSION_DAYS ?? "7", 10) || 7),
);
const SESSION_TTL_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const LOCK_15_MS = 15 * 60 * 1000;
const LOCK_60_MS = 60 * 60 * 1000;
const SESSION_COLLECTION = "admin_sessions";
const USERS_COLLECTION = "admin_users";
const ATTEMPTS_COLLECTION = "admin_login_attempts";
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
// Valid bcrypt hash of a random string — compared when the account is unknown
// so unknown-email and wrong-password requests take similar time.
const DUMMY_HASH = "$2b$12$Lnz7XqYBwVzJerkurNIA6.EaF4fZfk1F0yhArCxtc1Zassqfvk.VW";

interface AdminUserDoc {
  _id: ObjectId;
  email: string;
  passwordHash: string;
  role?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

interface AdminSessionDoc {
  _id: ObjectId;
  tokenHash: string;
  email: string;
  createdAt: Date;
  expiresAt: Date;
  lastSeenAt: Date;
}

interface LoginAttemptDoc {
  _id: string;
  failures: number;
  updatedAt: Date;
  lockedUntil: Date | null;
}

const globalForAdminIndexes = globalThis as typeof globalThis & {
  adminAuthIndexes?: Promise<void>;
};

async function ensureAuthIndexes(db: Db): Promise<void> {
  if (!globalForAdminIndexes.adminAuthIndexes) {
    const promise = (async () => {
      const sessions = db.collection(SESSION_COLLECTION);
      const users = db.collection(USERS_COLLECTION);
      const attempts = db.collection(ATTEMPTS_COLLECTION);
      await Promise.all([
        sessions.createIndex({ tokenHash: 1 }, { unique: true, name: "tokenHash_unique" }),
        sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "expires_ttl" }),
        users.createIndex({ email: 1 }, { unique: true, name: "email_unique" }),
        attempts.createIndex({ updatedAt: 1 }, { expireAfterSeconds: 86400, name: "attempts_ttl" }),
      ]);
    })();
    globalForAdminIndexes.adminAuthIndexes = promise;
    void promise.catch(() => {
      if (globalForAdminIndexes.adminAuthIndexes === promise) {
        delete globalForAdminIndexes.adminAuthIndexes;
      }
    });
  }
  await globalForAdminIndexes.adminAuthIndexes;
}

export function adminEmail(): string {
  return (process.env.ADMIN_EMAIL?.trim() || DEFAULT_ADMIN_EMAIL).toLowerCase();
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function hashKey(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function isValidPasswordHash(value: string | undefined): boolean {
  return Boolean(value && BCRYPT_HASH_PATTERN.test(value.trim()));
}

function envPasswordHash(): string | null {
  const hash = process.env.ADMIN_PASSWORD_HASH?.trim();
  return isValidPasswordHash(hash) ? (hash as string) : null;
}

async function requestIsHttps(): Promise<boolean> {
  // headers() is a request-time API; let Next's dynamic bailout propagate
  // instead of swallowing it (it is only called from actions/route handlers).
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (proto) return proto === "https";
  const origin = h.get("origin");
  if (origin) return origin.startsWith("https://");
  const host = h.get("host") ?? "";
  if (host.startsWith("localhost") || host.startsWith("127.0.0.1")) return false;
  return process.env.VERCEL === "1";
}

/** Same-origin check for mutating admin API requests (CSRF defence-in-depth). */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    const host =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host");
    if (!host) return false;
    try {
      return new URL(origin).host.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) return fetchSite === "same-origin";
  // Non-browser clients with the HttpOnly session cookie are not CSRF vectors.
  return true;
}

/** Server Actions: reject cross-site form posts explicitly as an extra guard. */
export async function assertSameOriginAction(): Promise<void> {
  const h = await headers();
  const origin = h.get("origin");
  const fetchSite = h.get("sec-fetch-site");
  if (fetchSite === "cross-site") throw new Error("cross_site");
  if (!origin) return;
  const host = h.get("x-forwarded-host")?.split(",")[0]?.trim() || h.get("host");
  if (!host || new URL(origin).host.toLowerCase() !== host.toLowerCase()) {
    throw new Error("cross_site");
  }
}

async function getRequestIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return h.get("x-real-ip")?.trim() || "unknown";
}

export interface AdminSession {
  id: string;
  email: string;
  createdAt: string;
  expiresAt: string;
}

export interface AdminAuthStatus {
  databaseConfigured: boolean;
  databaseOk: boolean;
  envHashConfigured: boolean;
  dbAdminConfigured: boolean;
  passwordConfigured: boolean;
  source: "db" | "env" | "none";
  emailNotificationsConfigured: boolean;
  sessionDays: number;
}

async function findAdminAccount(
  db: Db,
  email: string,
): Promise<{ hash: string; source: "db" | "env" } | null> {
  const users = db.collection<AdminUserDoc>(USERS_COLLECTION);
  const user = await users.findOne({ email });
  if (user && typeof user.passwordHash === "string" && isValidPasswordHash(user.passwordHash)) {
    return { hash: user.passwordHash, source: "db" };
  }
  const envHash = envPasswordHash();
  if (envHash && email === adminEmail()) {
    return { hash: envHash, source: "env" };
  }
  return null;
}

export async function getAdminAuthStatus(): Promise<AdminAuthStatus> {
  const envHashConfigured = Boolean(envPasswordHash());
  const databaseConfigured = isMongoConfigured();
  let databaseOk = false;
  let dbAdminConfigured = false;
  let source: AdminAuthStatus["source"] = envHashConfigured ? "env" : "none";

  if (databaseConfigured) {
    try {
      const db = await getMongoDb();
      await ensureAuthIndexes(db);
      await db.command({ ping: 1 });
      databaseOk = true;
      const user = await db
        .collection<AdminUserDoc>(USERS_COLLECTION)
        .findOne({ email: adminEmail() });
      dbAdminConfigured = Boolean(user && isValidPasswordHash(user.passwordHash));
      if (dbAdminConfigured) source = "db";
    } catch {
      databaseOk = false;
    }
  }

  return {
    databaseConfigured,
    databaseOk,
    envHashConfigured,
    dbAdminConfigured,
    passwordConfigured: databaseOk && (dbAdminConfigured || envHashConfigured),
    source,
    emailNotificationsConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
    sessionDays: SESSION_DAYS,
  };
}

export type AdminAuthResult =
  | { ok: true; email: string; source: "db" | "env" }
  | { ok: false; reason: "invalid" | "rate_limited" | "unconfigured"; retryAfterSeconds?: number };

async function readAttempt(
  db: Db,
  key: string,
): Promise<{ lockedUntil: number | null; failures: number; updatedAt: number }> {
  const doc = await db
    .collection<LoginAttemptDoc>(ATTEMPTS_COLLECTION)
    .findOne({ _id: key });
  if (!doc) return { lockedUntil: null, failures: 0, updatedAt: 0 };
  return {
    lockedUntil: doc.lockedUntil ? new Date(doc.lockedUntil).getTime() : null,
    failures: typeof doc.failures === "number" ? doc.failures : 0,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).getTime() : 0,
  };
}

async function recordFailure(db: Db, key: string, now: number): Promise<number | null> {
  const coll = db.collection<LoginAttemptDoc>(ATTEMPTS_COLLECTION);
  const current = await readAttempt(db, key);
  const failures = now - current.updatedAt < ATTEMPT_WINDOW_MS ? current.failures + 1 : 1;
  let lockedUntil: Date | null = null;
  if (failures >= 10) lockedUntil = new Date(now + LOCK_60_MS);
  else if (failures >= 5) lockedUntil = new Date(now + LOCK_15_MS);
  await coll.updateOne(
    { _id: key },
    { $set: { failures, updatedAt: new Date(now), lockedUntil } },
    { upsert: true },
  );
  return lockedUntil ? lockedUntil.getTime() : null;
}

/** Verifies credentials with persistent rate limiting and bcrypt comparison. */
export async function authenticateAdmin(
  rawEmail: string,
  password: string,
): Promise<AdminAuthResult> {
  const email = normalizeEmail(rawEmail);
  if (!email || !password || email.length > 254 || password.length > 200) {
    return { ok: false, reason: "invalid" };
  }
  if (!isMongoConfigured()) {
    return { ok: false, reason: "unconfigured" };
  }

  let db: Db;
  try {
    db = await getMongoDb();
    await ensureAuthIndexes(db);
  } catch {
    return { ok: false, reason: "unconfigured" };
  }

  const ip = await getRequestIp();
  const keys = [`ip:${hashKey(ip)}`, `email:${hashKey(email)}`];
  const now = Date.now();

  let longestLock = 0;
  for (const key of keys) {
    const attempt = await readAttempt(db, key);
    if (attempt.lockedUntil && attempt.lockedUntil > now) {
      longestLock = Math.max(longestLock, attempt.lockedUntil - now);
    }
  }
  if (longestLock > 0) {
    return {
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: Math.max(1, Math.ceil(longestLock / 1000)),
    };
  }

  let account: { hash: string; source: "db" | "env" } | null = null;
  try {
    account = await findAdminAccount(db, email);
  } catch {
    account = null;
  }

  let valid = false;
  try {
    valid = await bcrypt.compare(password, account ? account.hash : DUMMY_HASH);
  } catch {
    valid = false;
  }

  if (valid && account) {
    await db
      .collection<LoginAttemptDoc>(ATTEMPTS_COLLECTION)
      .deleteMany({ _id: { $in: keys } });
    return { ok: true, email, source: account.source };
  }

  // If the configured admin email has no password source at all, say so
  // instead of pretending the password was merely wrong.
  if (!account && email === adminEmail() && !envPasswordHash()) {
    let dbUser: AdminUserDoc | null = null;
    try {
      dbUser = await db.collection<AdminUserDoc>(USERS_COLLECTION).findOne({ email });
    } catch {
      dbUser = null;
    }
    if (!dbUser) return { ok: false, reason: "unconfigured" };
  }

  let lockUntil = 0;
  const failNow = Date.now();
  for (const key of keys) {
    const locked = await recordFailure(db, key, failNow);
    if (locked) lockUntil = Math.max(lockUntil, locked);
  }
  if (lockUntil > failNow) {
    return {
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: Math.max(1, Math.ceil((lockUntil - failNow) / 1000)),
    };
  }
  return { ok: false, reason: "invalid" };
}

/** Creates a session document and writes the HttpOnly cookie. */
export async function createAdminSession(email: string): Promise<void> {
  const db = await getMongoDb();
  await ensureAuthIndexes(db);
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  await db.collection(SESSION_COLLECTION).insertOne({
    tokenHash: hashToken(token),
    email: normalizeEmail(email),
    createdAt: now,
    expiresAt,
    lastSeenAt: now,
  });

  const store = await cookies();
  store.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: await requestIsHttps(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    maxAge: SESSION_TTL_MS / 1000,
    priority: "high",
  });
}

export async function getAdminSession(): Promise<AdminSession | null> {
  // Read cookies outside the try/catch: during prerender Next throws a
  // dynamic-bailout error here, which must propagate to mark the route
  // request-time (swallowing it would attempt a DB read without a request).
  const store = await cookies();
  const token = store.get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const db = await getMongoDb();
    await ensureAuthIndexes(db);
    const now = new Date();
    const doc = await db
      .collection<AdminSessionDoc>(SESSION_COLLECTION)
      .findOne({ tokenHash: hashToken(token), expiresAt: { $gt: now } });
    if (!doc) return null;
    // Sliding "last seen" without extending the absolute session lifetime.
    if (!doc.lastSeenAt || now.getTime() - new Date(doc.lastSeenAt).getTime() > 10 * 60 * 1000) {
      void db
        .collection<AdminSessionDoc>(SESSION_COLLECTION)
        .updateOne({ _id: doc._id }, { $set: { lastSeenAt: now } })
        .catch(() => undefined);
    }
    return {
      id: String(doc._id),
      email: doc.email,
      createdAt: new Date(doc.createdAt).toISOString(),
      expiresAt: new Date(doc.expiresAt).toISOString(),
    };
  } catch {
    return null;
  }
}

export async function requireAdminPage(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  return session;
}

export async function destroyAdminSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(ADMIN_SESSION_COOKIE)?.value;
  if (token) {
    try {
      const db = await getMongoDb();
      await db
        .collection<AdminSessionDoc>(SESSION_COLLECTION)
        .deleteOne({ tokenHash: hashToken(token) });
    } catch {
      /* still clear the cookie so the browser signs out */
    }
  }
  store.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: await requestIsHttps(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
