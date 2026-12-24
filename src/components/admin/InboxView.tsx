"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  AtSign,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Copy,
  Eye,
  Inbox,
  MailOpen,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  fieldLabel,
  formatAdminDateTime,
  formatFieldValue,
  isSubmissionStatus,
  sourceLabel,
  STATUS_LABELS,
  type AdminSubmission,
  type ListSubmissionsResponse,
  type SubmissionStatus,
  type SubmissionsMeta,
} from "@/lib/admin-types";

const PAGE_SIZE = 25;
const STATUS_FILTERS: Array<{ value: SubmissionStatus | "all"; label: string }> = [
  { value: "all", label: "All statuses" },
  { value: "new", label: "New" },
  { value: "read", label: "Read" },
  { value: "replied", label: "Replied" },
  { value: "archived", label: "Archived" },
];

interface InboxViewProps {
  archivedOnly: boolean;
  initialOpenId?: string;
}

function drawerFocusable(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null || el === document.activeElement);
}

export function InboxView({ archivedOnly, initialOpenId }: InboxViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const basePath = pathname || (archivedOnly ? "/admin/archived" : "/admin/inbox");

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [status, setStatus] = useState<SubmissionStatus | "all">("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState<"new" | "old">("new");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [items, setItems] = useState<AdminSubmission[]>([]);
  const [meta, setMeta] = useState<SubmissionsMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadedOnce, setLoadedOnce] = useState(false);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminSubmission | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const confirmDeleteRef = useRef(false);

  const listSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const rowFocusRef = useRef<HTMLElement | null>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);

  /* Debounce search input. */
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 280);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    confirmDeleteRef.current = confirmDelete;
  }, [confirmDelete]);

  /* Auto-dismiss toast notices. */
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /* Load paginated, filtered submissions from the protected API. */
  useEffect(() => {
    const seq = ++listSeqRef.current;
    const controller = new AbortController();

    const load = async () => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      params.set("status", archivedOnly ? "archived" : status);
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      params.set("sort", sort);
      params.set("page", String(page));
      params.set("limit", String(PAGE_SIZE));

      try {
        const response = await fetch(`/api/admin/submissions?${params.toString()}`, {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.status === 401) {
          router.replace(`/admin/login?next=${encodeURIComponent(basePath)}`);
          return;
        }
        const payload = (await response.json().catch(() => null)) as
          | (ListSubmissionsResponse & { error?: undefined })
          | { error?: { message?: string } }
          | null;
        if (!response.ok) {
          const message =
            payload && "error" in payload && payload.error?.message
              ? payload.error.message
              : "Submissions could not be loaded right now.";
          throw new Error(message);
        }
        if (seq !== listSeqRef.current) return;
        const data = payload as ListSubmissionsResponse;
        setItems(Array.isArray(data.items) ? data.items : []);
        setMeta(data.meta);
        setLoadedOnce(true);
      } catch (err) {
        if (controller.signal.aborted || seq !== listSeqRef.current) return;
        setError(err instanceof Error ? err.message : "Submissions could not be loaded right now.");
        setLoadedOnce(true);
      } finally {
        if (seq === listSeqRef.current) setLoading(false);
      }
    };

    void load();
    return () => controller.abort();
  }, [archivedOnly, status, debouncedQuery, fromDate, toDate, sort, page, reloadKey, basePath, router]);

  const openSubmission = useCallback(
    async (id: string, focusOrigin?: HTMLElement | null) => {
      const seq = ++detailSeqRef.current;
      rowFocusRef.current = focusOrigin ?? (document.activeElement as HTMLElement | null);
      setDetailId(id);
      setSelected(null);
      setDetailError(null);
      setConfirmDelete(false);
      setCopied(false);
      setDetailLoading(true);
      try {
        const response = await fetch(`/api/admin/submissions/${encodeURIComponent(id)}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (response.status === 401) {
          router.replace(`/admin/login?next=${encodeURIComponent(basePath)}`);
          return;
        }
        const payload = (await response.json().catch(() => null)) as
          | { submission?: AdminSubmission; error?: { message?: string } }
          | null;
        if (seq !== detailSeqRef.current) return;
        if (!response.ok || !payload?.submission) {
          setDetailError(payload?.error?.message || "This submission could not be loaded.");
        } else {
          setSelected(payload.submission);
        }
      } catch {
        if (seq === detailSeqRef.current) {
          setDetailError("This submission could not be loaded right now.");
        }
      } finally {
        if (seq === detailSeqRef.current) setDetailLoading(false);
      }
    },
    [basePath, router],
  );

  const closeDrawer = useCallback(() => {
    detailSeqRef.current++;
    setDetailId(null);
    setSelected(null);
    setDetailError(null);
    setDetailLoading(false);
    setConfirmDelete(false);
    setCopied(false);
    if (window.location.search.includes("open=")) {
      router.replace(basePath, { scroll: false });
    }
    const focusTarget = rowFocusRef.current;
    rowFocusRef.current = null;
    window.setTimeout(() => {
      if (focusTarget && document.contains(focusTarget)) focusTarget.focus();
    }, 0);
  }, [basePath, router]);

  /* Deep link: /admin/inbox?open=<id> from overview recent activity. */
  useEffect(() => {
    if (!initialOpenId) return;
    const timer = window.setTimeout(() => {
      void openSubmission(initialOpenId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialOpenId, openSubmission]);

  /* Drawer focus management, escape key and scroll lock. */
  useEffect(() => {
    if (!detailId) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 30);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (confirmDeleteRef.current) {
          setConfirmDelete(false);
        } else {
          closeDrawer();
        }
        return;
      }
      if (event.key !== "Tab") return;
      const focusables = drawerFocusable(drawerRef.current);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (active === first || !drawerRef.current?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      void previousFocus;
    };
  }, [detailId, detailError, detailLoading, closeDrawer]);

  useEffect(() => {
    if (confirmDelete) cancelDeleteRef.current?.focus();
  }, [confirmDelete]);

  const changeStatus = async (nextStatus: SubmissionStatus) => {
    if (!selected || updating) return;
    setUpdating(true);
    try {
      const response = await fetch(`/api/admin/submissions/${encodeURIComponent(selected.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (response.status === 401) {
        router.replace(`/admin/login?next=${encodeURIComponent(basePath)}`);
        return;
      }
      const payload = (await response.json().catch(() => null)) as
        | { submission?: AdminSubmission; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.submission) {
        throw new Error(payload?.error?.message || "The status could not be updated.");
      }
      setSelected(payload.submission);
      setItems((current) =>
        current.map((item) => (item.id === payload.submission?.id ? payload.submission! : item)),
      );
      setNotice(`Marked as ${STATUS_LABELS[nextStatus].toLowerCase()}.`);
      setReloadKey((value) => value + 1);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "The status could not be updated.");
    } finally {
      setUpdating(false);
    }
  };

  const deleteSelected = async () => {
    if (!selected || updating) return;
    setUpdating(true);
    try {
      const response = await fetch(`/api/admin/submissions/${encodeURIComponent(selected.id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (response.status === 401) {
        router.replace(`/admin/login?next=${encodeURIComponent(basePath)}`);
        return;
      }
      if (response.status !== 204 && response.status !== 200) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        throw new Error(payload?.error?.message || "The submission could not be deleted.");
      }
      const deletedId = selected.id;
      detailSeqRef.current++;
      setDetailId(null);
      setSelected(null);
      setConfirmDelete(false);
      setItems((current) => current.filter((item) => item.id !== deletedId));
      setNotice("Submission deleted.");
      if (window.location.search.includes("open=")) {
        router.replace(basePath, { scroll: false });
      }
      setReloadKey((value) => value + 1);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "The submission could not be deleted.");
    } finally {
      setUpdating(false);
    }
  };

  const copyEmail = async () => {
    if (!selected?.email) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(selected.email);
      } else {
        const area = document.createElement("textarea");
        area.value = selected.email;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice("Could not copy the email address. Select it manually instead.");
    }
  };

  const resetFilters = () => {
    setQuery("");
    setDebouncedQuery("");
    setStatus("all");
    setFromDate("");
    setToDate("");
    setSort("new");
    setPage(1);
  };

  const hasFilters = Boolean(
    query || debouncedQuery || (status !== "all" && !archivedOnly) || fromDate || toDate || sort !== "new",
  );

  const onSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      setDebouncedQuery(query.trim());
      setPage(1);
    }
  };

  const additionalEntries = selected ? Object.entries(selected.additionalFields) : [];
  const drawerOpen = detailId !== null;
  const activeFilterStatus: SubmissionStatus | "all" = archivedOnly ? "archived" : status;
  const title = archivedOnly ? "Archived" : "Inbox";
  const subtitle = archivedOnly
    ? "Archived submissions are kept for your records and can be restored to the inbox at any time."
    : "Search, review and manage every message sent through your portfolio contact form.";

  return (
    <div className="ad-content">
      <header className="ad-page-head">
        <div>
          <p className="ad-eyebrow">{archivedOnly ? "Archive" : "Submissions"}</p>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 className="ad-page-title">{title}</h1>
            {meta ? (
              <span className="ad-count-pill">
                {meta.total.toLocaleString("en-GB")} {meta.total === 1 ? "submission" : "submissions"}
              </span>
            ) : null}
          </div>
          <p className="ad-page-sub">{subtitle}</p>
        </div>
      </header>

      <div className="ad-inbox-layout">
        <section aria-label="Search and filter submissions" className="ad-filters">
          <div className="ad-filter-search">
            <Search aria-hidden="true" />
            <label htmlFor="inbox-search" className="sr-only">
              Search submissions
            </label>
            <input
              id="inbox-search"
              type="search"
              className="ad-input"
              placeholder="Search name, email, or message…"
              value={query}
              autoComplete="off"
              maxLength={200}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
                if (event.target.value.trim() === "") setDebouncedQuery("");
              }}
              onKeyDown={onSearchKeyDown}
            />
            {query ? (
              <button
                type="button"
                className="ad-filter-clear"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  setDebouncedQuery("");
                  setPage(1);
                }}
              >
                <X aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {!archivedOnly ? (
            <div className="ad-select-wrap ad-filter-select">
              <label htmlFor="inbox-status" className="sr-only">
                Filter by status
              </label>
              <select
                id="inbox-status"
                className="ad-select"
                value={status}
                onChange={(event) => {
                  const value = event.target.value;
                  setStatus(value === "all" || isSubmissionStatus(value) ? value : "all");
                  setPage(1);
                }}
              >
                {STATUS_FILTERS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" />
            </div>
          ) : null}

          <div className="ad-filter-date">
            <label htmlFor="inbox-from" className="sr-only">
              From date
            </label>
            <input
              id="inbox-from"
              type="date"
              className="ad-input"
              value={fromDate}
              max={toDate || undefined}
              aria-label="From date"
              onChange={(event) => {
                setFromDate(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="ad-filter-date">
            <label htmlFor="inbox-to" className="sr-only">
              To date
            </label>
            <input
              id="inbox-to"
              type="date"
              className="ad-input"
              value={toDate}
              min={fromDate || undefined}
              aria-label="To date"
              onChange={(event) => {
                setToDate(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="ad-select-wrap ad-filter-select">
            <label htmlFor="inbox-sort" className="sr-only">
              Sort submissions
            </label>
            <select
              id="inbox-sort"
              className="ad-select"
              value={sort}
              onChange={(event) => {
                setSort(event.target.value === "old" ? "old" : "new");
                setPage(1);
              }}
            >
              <option value="new">Newest first</option>
              <option value="old">Oldest first</option>
            </select>
            <ChevronDown aria-hidden="true" />
          </div>

          {hasFilters ? (
            <button type="button" className="ad-btn ad-btn--ghost ad-btn--sm ad-filter-reset" onClick={resetFilters}>
              <RotateCcw aria-hidden="true" />
              Reset
            </button>
          ) : null}
        </section>

        <div className="ad-filter-meta" aria-live="polite">
          {loading ? (
            <span>Updating results…</span>
          ) : meta ? (
            <span>
              {meta.total === 0
                ? "No matching submissions"
                : `Showing ${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total.toLocaleString("en-GB")}`}
              {debouncedQuery ? ` for “${debouncedQuery}”` : ""}
            </span>
          ) : (
            <span />
          )}
          {activeFilterStatus !== "all" && !archivedOnly ? (
            <span>Status: {STATUS_LABELS[activeFilterStatus]}</span>
          ) : null}
        </div>

        {error && loadedOnce && items.length === 0 ? (
          <div className="ad-card ad-error-state" role="alert">
            <span className="ad-empty-icon" aria-hidden="true">
              <CircleAlert />
            </span>
            <h3>Submissions could not be loaded</h3>
            <p>{error}</p>
            <button
              type="button"
              className="ad-btn ad-btn--primary"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              <RotateCcw aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : (
          <section className="ad-list-card" aria-label={`${title} submissions`} aria-busy={loading}>
            {error && items.length > 0 ? (
              <div style={{ padding: 12 }}>
                <div className="ad-alert" role="alert">
                  <CircleAlert aria-hidden="true" />
                  <span>{error}</span>
                  <button
                    type="button"
                    className="ad-btn ad-btn--sm"
                    onClick={() => setReloadKey((value) => value + 1)}
                  >
                    Retry
                  </button>
                </div>
              </div>
            ) : null}

            {loading && items.length === 0 ? (
              <div>
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="ad-skeleton-row" aria-hidden="true">
                    <span className="ad-skeleton ad-skeleton--wide" />
                    <span className="ad-skeleton ad-skeleton--wide" />
                    <span className="ad-skeleton ad-skeleton--mid" />
                    <span className="ad-skeleton ad-skeleton--short" />
                  </div>
                ))}
                <span className="sr-only">Loading submissions…</span>
              </div>
            ) : !loading && items.length === 0 && !error ? (
              <div className="ad-empty">
                <span className="ad-empty-icon" aria-hidden="true">
                  {archivedOnly ? <Archive /> : <Inbox />}
                </span>
                <h3>{hasFilters ? "No submissions match these filters" : archivedOnly ? "Nothing archived yet" : "No submissions yet"}</h3>
                <p>
                  {hasFilters
                    ? "Try a different search, status or date range."
                    : archivedOnly
                      ? "Submissions you archive from the inbox will appear here."
                      : "New messages and project inquiries from the contact form will appear here."}
                </p>
                {hasFilters ? (
                  <button type="button" className="ad-btn ad-btn--ghost" onClick={resetFilters}>
                    <RotateCcw aria-hidden="true" />
                    Clear filters
                  </button>
                ) : null}
              </div>
            ) : (
              <div style={{ opacity: loading ? 0.62 : 1, transition: "opacity 120ms ease" }}>
                <div className="ad-table-head" aria-hidden="true">
                  <span className="ad-cell-sender">Sender</span>
                  <span className="ad-cell-subject">Subject / inquiry</span>
                  <span className="ad-cell-source">Source</span>
                  <span className="ad-cell-date">Received</span>
                  <span className="ad-cell-status">Status</span>
                  <span className="ad-cell-chevron" />
                </div>
                <div>
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="ad-row"
                      aria-haspopup="dialog"
                      aria-label={`Open submission from ${item.name}, ${item.subject}, ${STATUS_LABELS[item.status]}`}
                      onClick={(event) => void openSubmission(item.id, event.currentTarget)}
                    >
                      <span className="ad-cell-sender">
                        <span className="ad-sender-name">{item.name}</span>
                        <span className="ad-sender-email">{item.email || "No email provided"}</span>
                      </span>
                      <span className="ad-cell-subject">
                        <span className="ad-subject-title">{item.subject}</span>
                        <span className="ad-subject-preview">
                          {item.message.replace(/\s+/g, " ").slice(0, 120) || "No message"}
                        </span>
                      </span>
                      <span className="ad-cell-source">{sourceLabel(item.source)}</span>
                      <span className="ad-cell-date">{formatAdminDateTime(item.createdAt)}</span>
                      <span className="ad-cell-status">
                        <span className={`ad-pill ad-pill--${item.status}`}>
                          <span className="ad-pill-dot" aria-hidden="true" />
                          {STATUS_LABELS[item.status]}
                        </span>
                      </span>
                      <span className="ad-cell-chevron" aria-hidden="true">
                        <ChevronRight />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {meta && meta.total > 0 ? (
              <nav className="ad-pagination" aria-label="Submission pagination">
                <span>
                  Page {meta.page} of {meta.pages}
                </span>
                <div className="ad-pagination-actions">
                  <button
                    type="button"
                    className="ad-btn ad-btn--ghost ad-btn--sm"
                    disabled={meta.page <= 1 || loading}
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                  >
                    Previous
                  </button>
                  <span className="ad-pagination-page">
                    {(meta.page - 1) * meta.limit + 1}–
                    {Math.min(meta.page * meta.limit, meta.total)} / {meta.total}
                  </span>
                  <button
                    type="button"
                    className="ad-btn ad-btn--ghost ad-btn--sm"
                    disabled={!meta.hasMore || loading}
                    onClick={() => setPage((value) => value + 1)}
                  >
                    Next
                  </button>
                </div>
              </nav>
            ) : null}
          </section>
        )}

        <p className="ad-settings-note">
          Tip: open any submission to read the full message, see every submitted field, change its
          status, reply by email or archive it.
        </p>
      </div>

      {drawerOpen ? (
        <div
          className="ad-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDrawer();
          }}
        >
          <div
            ref={drawerRef}
            className="ad-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="submission-drawer-title"
          >
            <div className="ad-drawer-head">
              <div className="ad-drawer-head-copy">
                <p className="ad-eyebrow" style={{ marginBottom: 2 }}>
                  Submission details
                </p>
                <h2 id="submission-drawer-title" className="ad-drawer-title">
                  {selected ? selected.name : detailLoading ? "Loading…" : "Submission"}
                </h2>
                {selected ? (
                  <p className="ad-drawer-email">{selected.email || "No email provided"}</p>
                ) : null}
              </div>
              {selected ? (
                <span className={`ad-pill ad-pill--${selected.status}`}>
                  <span className="ad-pill-dot" aria-hidden="true" />
                  {STATUS_LABELS[selected.status]}
                </span>
              ) : null}
              <button
                ref={closeButtonRef}
                type="button"
                className="ad-icon-btn"
                aria-label="Close submission details"
                onClick={closeDrawer}
              >
                <X aria-hidden="true" />
              </button>
            </div>

            <div className="ad-drawer-body">
              {detailLoading ? (
                <div aria-label="Loading submission" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <span className="ad-skeleton" style={{ width: "55%", height: 14 }} />
                  <span className="ad-skeleton" style={{ width: "38%" }} />
                  <span className="ad-skeleton" style={{ width: "100%", height: 96, borderRadius: 12 }} />
                  <span className="ad-skeleton" style={{ width: "70%" }} />
                  <span className="sr-only">Loading submission…</span>
                </div>
              ) : detailError ? (
                <div className="ad-alert" role="alert">
                  <CircleAlert aria-hidden="true" />
                  <span>{detailError}</span>
                </div>
              ) : selected ? (
                <>
                  <dl className="ad-meta-grid">
                    <div className="ad-meta-item">
                      <dt>From</dt>
                      <dd>{selected.name}</dd>
                    </div>
                    <div className="ad-meta-item">
                      <dt>Email</dt>
                      <dd>{selected.email || "Not provided"}</dd>
                    </div>
                    <div className="ad-meta-item">
                      <dt>Phone</dt>
                      <dd>{selected.phone || "Not collected"}</dd>
                    </div>
                    <div className="ad-meta-item">
                      <dt>Subject / inquiry</dt>
                      <dd>{selected.subject}</dd>
                    </div>
                    <div className="ad-meta-item">
                      <dt>Source form</dt>
                      <dd>{sourceLabel(selected.source)}</dd>
                    </div>
                    <div className="ad-meta-item">
                      <dt>Source page</dt>
                      <dd>{selected.sourcePage || "Not recorded"}</dd>
                    </div>
                    <div className="ad-meta-item">
                      <dt>Received</dt>
                      <dd>{formatAdminDateTime(selected.createdAt)}</dd>
                    </div>
                    <div className="ad-meta-item">
                      <dt>Last updated</dt>
                      <dd>{formatAdminDateTime(selected.updatedAt)}</dd>
                    </div>
                  </dl>

                  <div className="ad-message-block">
                    <h3 className="ad-section-title">Message</h3>
                    <p className="ad-message">{selected.message || "No message was provided."}</p>
                  </div>

                  <div className="ad-message-block">
                    <h3 className="ad-section-title">Additional submitted fields</h3>
                    {additionalEntries.length > 0 ? (
                      <dl className="ad-fields-grid">
                        {additionalEntries.map(([key, value]) => (
                          <div key={key} className="ad-field-item">
                            <dt>{fieldLabel(key)}</dt>
                            <dd>{formatFieldValue(value)}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <p className="ad-settings-note">No additional fields were submitted.</p>
                    )}
                  </div>
                </>
              ) : null}
            </div>

            {selected ? (
              <div className="ad-drawer-foot">
                {confirmDelete ? (
                  <div className="ad-confirm" role="alertdialog" aria-label="Confirm deletion">
                    <span>Delete this submission permanently? This cannot be undone.</span>
                    <button
                      ref={cancelDeleteRef}
                      type="button"
                      className="ad-btn ad-btn--sm ad-btn--ghost"
                      disabled={updating}
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="ad-btn ad-btn--sm ad-btn--danger"
                      disabled={updating}
                      onClick={() => void deleteSelected()}
                    >
                      <Trash2 aria-hidden="true" />
                      {updating ? "Deleting…" : "Delete permanently"}
                    </button>
                  </div>
                ) : null}

                <div className="ad-action-row">
                  <button
                    type="button"
                    className="ad-btn ad-btn--sm"
                    disabled={updating || selected.status === "read"}
                    onClick={() => void changeStatus("read")}
                  >
                    <Eye aria-hidden="true" />
                    Mark as read
                  </button>
                  <button
                    type="button"
                    className="ad-btn ad-btn--sm"
                    disabled={updating || selected.status === "new"}
                    onClick={() => void changeStatus("new")}
                  >
                    <MailOpen aria-hidden="true" />
                    Mark as unread
                  </button>
                  <button
                    type="button"
                    className="ad-btn ad-btn--sm"
                    disabled={updating || selected.status === "replied"}
                    onClick={() => void changeStatus("replied")}
                  >
                    <Check aria-hidden="true" />
                    Mark as replied
                  </button>
                  {selected.status === "archived" ? (
                    <button
                      type="button"
                      className="ad-btn ad-btn--sm"
                      disabled={updating}
                      onClick={() => void changeStatus("read")}
                    >
                      <ArchiveRestore aria-hidden="true" />
                      Restore to inbox
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ad-btn ad-btn--sm"
                      disabled={updating}
                      onClick={() => void changeStatus("archived")}
                    >
                      <Archive aria-hidden="true" />
                      Archive
                    </button>
                  )}
                </div>

                <div className="ad-action-row">
                  <button
                    type="button"
                    className="ad-btn ad-btn--sm ad-btn--ghost"
                    disabled={!selected.email}
                    onClick={() => void copyEmail()}
                  >
                    {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                    {copied ? "Copied" : "Copy email"}
                  </button>
                  <a
                    className={`ad-btn ad-btn--sm ad-btn--ghost${selected.email ? "" : " is-disabled"}`}
                    aria-disabled={!selected.email}
                    href={
                      selected.email
                        ? `mailto:${selected.email.replace(/\s+/g, "")}?subject=${encodeURIComponent(
                            `Re: ${selected.subject || "Your inquiry"}`,
                          )}`
                        : undefined
                    }
                    onClick={(event) => {
                      if (!selected.email) event.preventDefault();
                    }}
                  >
                    <AtSign aria-hidden="true" />
                    Reply via email
                  </a>
                  <span style={{ flex: "1 1 auto" }} />
                  <button
                    type="button"
                    className="ad-btn ad-btn--sm ad-btn--danger"
                    disabled={updating}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div aria-live="polite" role="status" className="sr-only">
        {notice ?? ""}
      </div>
      {notice ? (
        <div className="ad-toast" role="status">
          {notice}
        </div>
      ) : null}
    </div>
  );
}
