"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Archive,
  ExternalLink,
  Inbox,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Settings,
  X,
} from "lucide-react";
import { logoutAction } from "@/app/admin/actions";

const NAV = [
  { href: "/admin", label: "Overview", Icon: LayoutDashboard, exact: true },
  { href: "/admin/inbox", label: "Inbox", Icon: Inbox, exact: false },
  { href: "/admin/archived", label: "Archived", Icon: Archive, exact: false },
  { href: "/admin/settings", label: "Settings", Icon: Settings, exact: false },
] as const;

export function AdminShell({ email, children }: { email: string; children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);

  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  const initial = (email || "A").slice(0, 1).toUpperCase();

  return (
    <div className="ad-shell">
      {open ? (
        <button
          type="button"
          className="ad-backdrop"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <aside
        id="admin-sidebar"
        className={`ad-sidebar${open ? " is-open" : ""}`}
        aria-label="Admin navigation"
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          <Link href="/admin" className="ad-brand" style={{ flex: 1 }} prefetch={false}>
            <span className="ad-brand-mark" aria-hidden="true">
              <Leaf width={17} height={17} />
            </span>
            <span className="ad-brand-copy">
              <span className="ad-brand-title">Portfolio Admin</span>
              <span className="ad-brand-sub">T. M. Saiful Islam</span>
            </span>
          </Link>
          <button
            type="button"
            className="ad-close-sidebar"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          >
            <X width={17} height={17} aria-hidden="true" />
          </button>
        </div>

        <p className="ad-nav-label">Workspace</p>
        <nav className="ad-nav" aria-label="Admin sections">
          {NAV.map(({ href, label, Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                prefetch={false}
                className={`ad-nav-link${active ? " is-active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="ad-sidebar-spacer" />

        <div className="ad-sidebar-foot">
          <a
            href="/"
            className="ad-sidebar-link"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink aria-hidden="true" />
            <span>View portfolio</span>
          </a>
          <div className="ad-account">
            <span className="ad-avatar" aria-hidden="true">
              {initial}
            </span>
            <span className="ad-account-copy">
              <span className="ad-account-role">Administrator</span>
              <span className="ad-account-email" title={email}>
                {email}
              </span>
            </span>
          </div>
          <form action={logoutAction}>
            <button type="submit" className="ad-sidebar-link ad-logout">
              <LogOut aria-hidden="true" />
              <span>Logout</span>
            </button>
          </form>
        </div>
      </aside>

      <div className="ad-main">
        <header className="ad-topbar">
          <button
            type="button"
            className="ad-menu-btn"
            aria-label="Open navigation"
            aria-controls="admin-sidebar"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            <Menu width={18} height={18} aria-hidden="true" />
          </button>
          <span className="ad-topbar-brand">
            <Leaf width={15} height={15} style={{ color: "var(--ad-accent)" }} aria-hidden="true" />
            Portfolio Admin
          </span>
          <span className="ad-avatar" aria-hidden="true" title={email}>
            {initial}
          </span>
        </header>
        {children}
      </div>
    </div>
  );
}
