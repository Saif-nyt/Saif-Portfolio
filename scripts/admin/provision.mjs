#!/usr/bin/env node
/**
 * One-time admin provisioning for the private portfolio dashboard.
 *
 * Usage:
 *   ADMIN_PASSWORD='a-long-unique-password' npm run admin:provision
 *     → hashes the password with bcrypt (cost 12) and upserts the admin user
 *       into MongoDB (`admin_users`) for MONGODB_DB (default "portfolio").
 *
 *   ADMIN_PASSWORD='a-long-unique-password' npm run admin:provision -- --hash-only
 *     → prints the bcrypt hash to paste into the ADMIN_PASSWORD_HASH env var
 *       (no database connection required).
 *
 * Reads MONGODB_URI, MONGODB_DB, ADMIN_EMAIL and ADMIN_PASSWORD from the
 * environment or a local .env.local / .env file (process env wins).
 * Never logs the password or the hash (except with --hash-only).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import { MongoClient } from "mongodb";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DEFAULT_EMAIL = "saifulislamnyt@gmail.com";
const BCRYPT_COST = 12;
const MIN_PASSWORD_LENGTH = 12;

function loadEnvFile(filename) {
  const file = path.join(ROOT, filename);
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

function fail(message) {
  console.error(`admin:provision — ${message}`);
  process.exit(1);
}

async function main() {
  loadEnvFile(".env.local");
  loadEnvFile(".env");

  const hashOnly = process.argv.includes("--hash-only");
  const email = (process.env.ADMIN_EMAIL || DEFAULT_EMAIL).trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";

  if (!password) {
    fail(
      "set ADMIN_PASSWORD to a strong password (at least 12 characters). Example: ADMIN_PASSWORD='…' npm run admin:provision",
    );
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    fail(`ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
  }
  if (password.length > 200) {
    fail("ADMIN_PASSWORD must be at most 200 characters long.");
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  if (hashOnly) {
    console.log(passwordHash);
    return;
  }

  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    fail("MONGODB_URI is not configured. Add it to .env.local or your environment.");
  }
  const dbName = process.env.MONGODB_DB?.trim() || "portfolio";

  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
    appName: "saif-portfolio-admin-provision",
  });
  try {
    await client.connect();
    const db = client.db(dbName);
    const users = db.collection("admin_users");
    await users.createIndex({ email: 1 }, { unique: true, name: "email_unique" });
    const now = new Date();
    await users.updateOne(
      { email },
      {
        $set: { email, passwordHash, role: "admin", updatedAt: now },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );
    console.log(`Admin account provisioned in database "${dbName}" for ${email}.`);
    console.log("Sign in at /admin/login. No password or hash was logged.");
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error("admin:provision failed:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
