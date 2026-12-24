import type { Metadata } from "next";
import { connection } from "next/server";
import { LogOut, ShieldCheck } from "lucide-react";
import { logoutAction } from "@/app/admin/actions";
import { formatAdminDateTime } from "@/lib/admin-types";
import { getAdminAuthStatus, requireAdminPage } from "@/server/admin-auth";

export const instant = false;

export const metadata: Metadata = {
  title: "Settings",
};

export default async function AdminSettingsPage() {
  await connection();
  const session = await requireAdminPage();
  const status = await getAdminAuthStatus();

  const passwordSource =
    status.source === "db"
      ? "Provisioned admin account in MongoDB"
      : status.source === "env"
        ? "Environment password hash (bcrypt)"
        : "Not configured";

  return (
    <div className="ad-content">
      <header className="ad-page-head">
        <div>
          <p className="ad-eyebrow">Settings</p>
          <h1 className="ad-page-title">Admin &amp; security</h1>
          <p className="ad-page-sub">
            Account details, session controls and the status of connected services. Sensitive
            credentials and password hashes are never displayed here.
          </p>
        </div>
      </header>

      <div className="ad-settings-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="ad-card" aria-labelledby="admin-account-title">
            <div className="ad-card-head">
              <h2 id="admin-account-title" className="ad-section-title">
                Admin account
              </h2>
              <span className="ad-pill ad-pill--new">
                <span className="ad-pill-dot" aria-hidden="true" />
                Administrator
              </span>
            </div>
            <dl className="ad-info-list">
              <div className="ad-info-row">
                <dt>Email address</dt>
                <dd>{session.email}</dd>
              </div>
              <div className="ad-info-row">
                <dt>Role</dt>
                <dd>Owner — full access to submissions</dd>
              </div>
              <div className="ad-info-row">
                <dt>Public registration</dt>
                <dd>Disabled</dd>
              </div>
              <div className="ad-info-row">
                <dt>Password authentication</dt>
                <dd>{passwordSource}</dd>
              </div>
              <div className="ad-info-row">
                <dt>Password hashing</dt>
                <dd>bcrypt (plain passwords are never stored)</dd>
              </div>
              <div className="ad-info-row">
                <dt>Session lifetime</dt>
                <dd>{status.sessionDays} days</dd>
              </div>
            </dl>
          </section>

          <section className="ad-card" aria-labelledby="service-status-title">
            <div className="ad-card-head">
              <h2 id="service-status-title" className="ad-section-title">
                Connected services
              </h2>
            </div>
            <dl className="ad-info-list">
              <div className="ad-info-row">
                <dt>MongoDB database</dt>
                <dd>
                  <span className={status.databaseOk ? "ad-badge-ok" : "ad-badge-off"}>
                    {status.databaseOk
                      ? "Connected"
                      : status.databaseConfigured
                        ? "Configured, unreachable"
                        : "Not configured"}
                  </span>
                </dd>
              </div>
              <div className="ad-info-row">
                <dt>Admin sign-in</dt>
                <dd>
                  <span className={status.passwordConfigured ? "ad-badge-ok" : "ad-badge-off"}>
                    {status.passwordConfigured ? "Ready" : "Needs setup"}
                  </span>
                </dd>
              </div>
              <div className="ad-info-row">
                <dt>Email notifications (Resend)</dt>
                <dd>
                  <span
                    className={status.emailNotificationsConfigured ? "ad-badge-ok" : "ad-badge-off"}
                  >
                    {status.emailNotificationsConfigured ? "Enabled" : "Not configured"}
                  </span>
                </dd>
              </div>
              <div className="ad-info-row">
                <dt>Contact form storage</dt>
                <dd>
                  <span className={status.databaseOk ? "ad-badge-ok" : "ad-badge-off"}>
                    {status.databaseOk ? "Saving submissions" : "Unavailable"}
                  </span>
                </dd>
              </div>
            </dl>
          </section>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="ad-card" aria-labelledby="session-title">
            <div className="ad-card-head">
              <h2 id="session-title" className="ad-section-title">
                Current session
              </h2>
            </div>
            <dl className="ad-info-list">
              <div className="ad-info-row">
                <dt>Signed in</dt>
                <dd>{formatAdminDateTime(session.createdAt)}</dd>
              </div>
              <div className="ad-info-row">
                <dt>Expires</dt>
                <dd>{formatAdminDateTime(session.expiresAt)}</dd>
              </div>
              <div className="ad-info-row">
                <dt>Cookie protection</dt>
                <dd>HttpOnly · SameSite=Lax · Secure on HTTPS</dd>
              </div>
            </dl>
            <div className="ad-card-body" style={{ paddingTop: 14 }}>
              <form action={logoutAction}>
                <button type="submit" className="ad-btn ad-btn--danger" style={{ width: "100%" }}>
                  <LogOut aria-hidden="true" />
                  Logout of this session
                </button>
              </form>
            </div>
          </section>

          <section className="ad-card" aria-labelledby="security-notes-title">
            <div className="ad-card-head">
              <h2 id="security-notes-title" className="ad-section-title">
                Security notes
              </h2>
              <ShieldCheck
                aria-hidden="true"
                width={16}
                height={16}
                style={{ color: "var(--ad-accent)" }}
              />
            </div>
            <div className="ad-card-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <p className="ad-settings-note">
                Every admin page and API route verifies the server-side session before returning
                private data. Signing out revokes the session in the database immediately.
              </p>
              <p className="ad-settings-note">
                To rotate the password, run <code>npm run admin:provision</code> with a new{" "}
                <code>ADMIN_PASSWORD</code>, or update <code>ADMIN_PASSWORD_HASH</code> in your
                deployment environment.
              </p>
              <p className="ad-settings-note">
                Failed sign-in attempts are rate-limited per IP and per email with progressive
                lockouts. No credentials or submission contents are written to server logs.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
