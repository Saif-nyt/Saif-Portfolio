"use server";

import { redirect } from "next/navigation";
import {
  assertSameOriginAction,
  authenticateAdmin,
  createAdminSession,
  destroyAdminSession,
} from "@/server/admin-auth";

type LoginState = { status: "idle" | "error"; message?: string };

function safeNextPath(value: string): string {
  if (!value || value.length > 200) return "/admin";
  if (!value.startsWith("/admin")) return "/admin";
  if (value.startsWith("//") || value.includes("\\")) return "/admin";
  if (value.startsWith("/admin/login")) return "/admin";
  return value;
}

function waitMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  if (minutes >= 60) {
    const hours = Math.round(minutes / 60);
    return `Too many failed sign-in attempts. Please try again in about ${hours} ${hours === 1 ? "hour" : "hours"}.`;
  }
  return `Too many failed sign-in attempts. Please try again in about ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

export async function loginAction(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  try {
    await assertSameOriginAction();
  } catch {
    return { status: "error", message: "Sign-in request rejected. Please reload the page and try again." };
  }

  const email = typeof formData.get("email") === "string" ? String(formData.get("email")) : "";
  const password =
    typeof formData.get("password") === "string" ? String(formData.get("password")) : "";
  const next = safeNextPath(typeof formData.get("next") === "string" ? String(formData.get("next")) : "");

  if (!email.trim() || !password) {
    return { status: "error", message: "Enter your email address and password." };
  }

  let result;
  try {
    result = await authenticateAdmin(email, password);
  } catch {
    return {
      status: "error",
      message: "Sign-in is temporarily unavailable. Please try again shortly.",
    };
  }

  if (!result.ok) {
    if (result.reason === "rate_limited") {
      return { status: "error", message: waitMessage(result.retryAfterSeconds ?? 60) };
    }
    if (result.reason === "unconfigured") {
      return {
        status: "error",
        message:
          "Admin sign-in is not configured on this server yet. Add ADMIN_PASSWORD_HASH (or provision an admin account) and try again.",
      };
    }
    return { status: "error", message: "Incorrect email or password." };
  }

  try {
    await createAdminSession(result.email);
  } catch {
    return {
      status: "error",
      message: "Your session could not be created. Please try again shortly.",
    };
  }

  redirect(next);
}

export async function logoutAction(): Promise<void> {
  try {
    await assertSameOriginAction();
    await destroyAdminSession();
  } catch {
    // Always send the visitor back to the login screen; destroyAdminSession
    // clears the cookie even when the database is unreachable.
    try {
      await destroyAdminSession();
    } catch {
      /* ignore */
    }
  }
  redirect("/admin/login");
}
