"use client";

import { Compass, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useGameMode, setStoredMode } from "@/lib/mode";
import { NAV_LINKS } from "@/lib/site";
import { useWorldState } from "@/lib/world/store";
import { ThemeToggle } from "./ThemeToggle";

function subscribeToScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true });
  return () => window.removeEventListener("scroll", callback);
}

export function Navbar({ avatar = null }: { avatar?: string | null }) {
  const pathname = usePathname();
  const { worldEntry } = useWorldState();
  const [mode] = useGameMode();
  const showSiteNavigation =
    mode === "quick" || pathname !== "/" || worldEntry === "inside";
  const [menuOpen, setMenuOpen] = useState(false);
  const open = menuOpen && showSiteNavigation;
  const menuRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const scrolled = useSyncExternalStore(
    subscribeToScroll,
    () => window.scrollY > 24,
    () => false,
  );

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        toggleRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || !menuRef.current) return;

      const focusables = menuRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || active === toggleRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        toggleRef.current?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    const firstLink = menuRef.current?.querySelector<HTMLElement>("a[href]");
    firstLink?.focus();

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const isActive = useCallback(
    (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href)),
    [pathname],
  );

  // Close the mobile menu when a compass / map link is activated.
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  if (pathname === "/neon" || pathname === "/worlds") return null;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-[70] transition-all duration-300 ${
        scrolled || open
          ? "border-b border-line bg-bgdeep/95"
          : "border-b border-line/40 bg-bgdeep/80"
      }`}
    >
      <div className="shell flex h-16 items-center justify-between gap-4 md:h-[4.5rem]">
        <Link
          href="/"
          onClick={closeMenu}
          className="group flex items-center gap-3 rounded-full py-1 pr-3 focus-visible:outline-2"
          aria-label="T. M. Saiful Islam — home"
        >
          <span
            aria-hidden="true"
            className="relative grid h-9 w-9 place-items-center overflow-hidden rounded-full border border-linestrong bg-accentsoft font-display text-sm font-semibold text-accent transition group-hover:shadow-[0_0_24px_-6px_rgba(99,245,231,0.8)]"
          >
            {avatar ? (
              <Image
                src={avatar}
                alt=""
                fill
                sizes="36px"
                priority
                className="object-cover"
              />
            ) : (
              "SI"
            )}
          </span>
          <span className="hidden whitespace-nowrap font-display text-sm font-medium tracking-wide text-ink lg:block">
            T. M. Saiful Islam
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {showSiteNavigation ? (
            <ul className="flex items-center gap-1">
              {NAV_LINKS.map((link) => {
                const active = isActive(link.href);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onClick={closeMenu}
                      aria-current={active ? "page" : undefined}
                      className={`relative inline-flex min-h-11 items-center rounded-full px-3 font-display text-sm transition lg:px-4 ${
                        active
                          ? "text-accent"
                          : "text-dim hover:text-ink"
                      }`}
                    >
                      {link.label}
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-3 bottom-1 h-px origin-left transition-transform duration-300 lg:inset-x-4 ${
                          active ? "scale-x-100 bg-accent shadow-[0_0_10px_rgba(99,245,231,0.9)]" : "scale-x-0 bg-transparent"
                        }`}
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <div className="ml-2 flex items-center gap-2">
            {showSiteNavigation ? (
              mode === "quick" ? (
                <button
                  type="button"
                  onClick={() => setStoredMode("immersive")}
                  aria-label="Enter the 3D world"
                  title="Enter the 3D world"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-3 font-mono text-[0.6rem] tracking-[0.14em] text-dim uppercase transition hover:border-linestrong hover:text-accent focus-visible:outline-2"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  <span>3D</span>
                </button>
              ) : (
                <Link
                  href="/"
                  onClick={closeMenu}
                  aria-label="Return to Arrival Valley"
                  title="Arrival Valley"
                  className="grid h-10 w-10 place-items-center rounded-full border border-line text-dim transition hover:border-linestrong hover:text-accent focus-visible:outline-2"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                </Link>
              )
            ) : null}
            <ThemeToggle />
            {showSiteNavigation ? (
              <Link
                href="/worlds"
                aria-label="Open world selection"
                title="World selection"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-3 font-mono text-[0.6rem] tracking-[0.14em] text-dim uppercase transition hover:border-linestrong hover:text-accent focus-visible:outline-2"
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
                <span>Worlds</span>
              </Link>
            ) : null}
            {showSiteNavigation ? (
              <Link
                href="/contact"
                className="btn-primary hidden whitespace-nowrap !min-h-[2.5rem] !px-5 text-sm xl:inline-flex"
              >
                Start a Project
              </Link>
            ) : null}
          </div>
        </nav>

        <div className="flex items-center gap-2 md:hidden">
          {showSiteNavigation ? (
            mode === "quick" ? (
              <button
                type="button"
                onClick={() => setStoredMode("immersive")}
                aria-label="Enter the 3D world"
                title="Enter the 3D world"
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line px-3 font-mono text-[0.58rem] tracking-[0.14em] text-dim uppercase transition hover:border-linestrong hover:text-accent"
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
                <span>3D</span>
              </button>
            ) : (
              <Link
                href="/"
                onClick={closeMenu}
                aria-label="Return to Arrival Valley"
                title="Arrival Valley"
                className="grid h-11 w-11 place-items-center rounded-full border border-line text-dim transition hover:border-linestrong hover:text-accent"
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
              </Link>
            )
          ) : null}
          <ThemeToggle />
          {showSiteNavigation ? (
            <Link
              href="/worlds"
              aria-label="Open world selection"
              title="World selection"
              className="grid h-11 w-11 place-items-center rounded-full border border-line text-dim transition hover:border-linestrong hover:text-accent"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null}
          {showSiteNavigation ? (
            <button
              ref={toggleRef}
              type="button"
              className="grid h-11 w-11 place-items-center rounded-full border border-line bg-panel text-ink"
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMenuOpen((value) => !value)}
            >
              {open ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          ) : null}
        </div>
      </div>

      <div
        id="mobile-menu"
        ref={menuRef}
        hidden={!open || !showSiteNavigation}
        className="border-t border-line bg-bgdeep/95 md:hidden"
      >
        <nav aria-label="Mobile" className="shell py-6">
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((link, index) => {
              const active = isActive(link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={closeMenu}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[3.5rem] items-center justify-between rounded-2xl px-4 py-4 font-display text-lg transition ${
                      active
                        ? "border border-linestrong bg-accentsoft text-accent"
                        : "border border-transparent text-ink hover:bg-accentsoft"
                    }`}
                  >
                    {link.label}
                    <span className="font-mono text-xs text-faint" aria-hidden="true">
                      0{index + 1}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href="/contact" onClick={closeMenu} className="btn-primary mt-6 w-full">
            Start a Project
          </Link>
        </nav>
      </div>
    </header>
  );
}
