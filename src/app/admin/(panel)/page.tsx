import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CalendarRange,
  CircleAlert,
  Eye,
  Inbox,
  Mail,
  Reply,
} from "lucide-react";
import {
  formatAdminDateTime,
  STATUS_LABELS,
  type AdminSubmission,
  type SubmissionStats,
} from "@/lib/admin-types";
import { requireAdminPage } from "@/server/admin-auth";
import { getSubmissionStats, listSubmissions } from "@/server/inquiries";

export const instant = false;

export const metadata: Metadata = {
  title: "Overview",
};

type StatCard = {
  label: string;
  value: number;
  note: string;
  Icon: typeof Inbox;
};

export default async function AdminOverviewPage() {
  await connection();
  await requireAdminPage();

  let stats: SubmissionStats | null = null;
  let recent: AdminSubmission[] = [];
  let loadError = false;

  try {
    const [statsResult, recentResult] = await Promise.all([
      getSubmissionStats(),
      listSubmissions({ status: "all", sort: "new", limit: 6 }),
    ]);
    stats = statsResult;
    recent = recentResult.items;
  } catch (error) {
    loadError = true;
    console.error("admin overview data failed", {
      errorName: error instanceof Error ? error.name : typeof error,
    });
  }

  const cards: StatCard[] = stats
    ? [
        { label: "Total submissions", value: stats.total, note: "All time", Icon: Inbox },
        { label: "New / unread", value: stats.new, note: "Awaiting review", Icon: Mail },
        { label: "Read", value: stats.read, note: "Opened, not replied", Icon: Eye },
        { label: "Replied", value: stats.replied, note: "Answered", Icon: Reply },
        { label: "Received today", value: stats.today, note: "Since midnight", Icon: CalendarDays },
        {
          label: "Received this month",
          value: stats.thisMonth,
          note: "Current calendar month",
          Icon: CalendarRange,
        },
      ]
    : [];

  return (
    <div className="ad-content">
      <header className="ad-page-head">
        <div>
          <p className="ad-eyebrow">Overview</p>
          <h1 className="ad-page-title">Dashboard</h1>
          <p className="ad-page-sub">
            Messages and project inquiries sent through your portfolio contact form.
          </p>
        </div>
        <Link href="/admin/inbox" className="ad-btn" prefetch={false}>
          Open inbox
          <ArrowRight aria-hidden="true" />
        </Link>
      </header>

      {loadError || !stats ? (
        <div className="ad-alert" role="alert">
          <CircleAlert aria-hidden="true" />
          <span>
            Submissions could not be loaded from the database right now. Check the MongoDB
            connection in your deployment environment and refresh this page.
          </span>
        </div>
      ) : (
        <>
          <section aria-label="Submission statistics" className="ad-stats">
            {cards.map(({ label, value, note, Icon }) => (
              <div key={label} className="ad-stat">
                <span className="ad-stat-icon" aria-hidden="true">
                  <Icon />
                </span>
                <div className="ad-stat-copy">
                  <span className="ad-stat-label">{label}</span>
                  <span className="ad-stat-value">{value.toLocaleString("en-GB")}</span>
                  <span className="ad-stat-note">{note}</span>
                </div>
              </div>
            ))}
          </section>

          <section className="ad-card ad-activity" aria-labelledby="recent-activity-title">
            <div className="ad-card-head">
              <h2 id="recent-activity-title" className="ad-section-title">
                Recent activity
              </h2>
              <Link href="/admin/inbox" className="ad-link" prefetch={false}>
                View all submissions
                <ArrowRight aria-hidden="true" />
              </Link>
            </div>

            {recent.length === 0 ? (
              <div className="ad-empty">
                <span className="ad-empty-icon" aria-hidden="true">
                  <Inbox />
                </span>
                <h3>No submissions yet</h3>
                <p>
                  When a visitor sends a message or project inquiry through the contact form, it
                  will appear here with all of its submitted details.
                </p>
                <a href="/contact" className="ad-btn ad-btn--ghost" target="_blank" rel="noopener noreferrer">
                  Open contact form
                  <ArrowRight aria-hidden="true" />
                </a>
              </div>
            ) : (
              <div>
                {recent.map((item) => (
                  <Link
                    key={item.id}
                    href={`/admin/inbox?open=${encodeURIComponent(item.id)}`}
                    prefetch={false}
                    className="ad-activity-row"
                  >
                    <span className="ad-activity-sender">
                      <span className="ad-activity-name">{item.name}</span>
                      <span className="ad-activity-email">{item.email || "No email provided"}</span>
                    </span>
                    <span className="ad-activity-subject">{item.subject}</span>
                    <span className={`ad-pill ad-pill--${item.status}`}>
                      <span className="ad-pill-dot" aria-hidden="true" />
                      {STATUS_LABELS[item.status]}
                    </span>
                    <span className="ad-activity-date">{formatAdminDateTime(item.createdAt)}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
