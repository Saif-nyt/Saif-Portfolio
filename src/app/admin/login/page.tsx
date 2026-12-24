import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Leaf } from "lucide-react";
import { LoginForm } from "@/components/admin/LoginForm";
import { safeAdminNextPath } from "@/lib/admin-types";
import { getAdminAuthStatus, getAdminSession } from "@/server/admin-auth";

export const instant = false;

export const metadata: Metadata = {
  title: "Sign in",
  description: "Private admin sign-in for portfolio submissions.",
  robots: { index: false, follow: false, nocache: true },
};

type LoginSearchParams = Promise<{ next?: string | string[] }>;

export default async function AdminLoginPage({ searchParams }: { searchParams: LoginSearchParams }) {
  await connection();
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = safeAdminNextPath(rawNext);

  const session = await getAdminSession();
  if (session) redirect(nextPath);

  const status = await getAdminAuthStatus();

  return (
    <div className="ad-auth">
      <div className="ad-auth-card">
        <div className="ad-auth-head">
          <span className="ad-auth-mark" aria-hidden="true">
            <Leaf width={19} height={19} />
          </span>
          <div>
            <p className="ad-eyebrow">Portfolio Admin</p>
            <h1 className="ad-auth-title">Sign in to your console</h1>
          </div>
          <p className="ad-auth-sub">
            Private access to contact-form inquiries and project requests sent through the
            portfolio.
          </p>
        </div>

        <LoginForm next={nextPath} configured={status.passwordConfigured} />

        <div className="ad-auth-foot">
          <span>Authorised administrator access only. No public registration.</span>
          <Link href="/">
            <ArrowLeft aria-hidden="true" />
            Back to portfolio
          </Link>
        </div>
      </div>
    </div>
  );
}
