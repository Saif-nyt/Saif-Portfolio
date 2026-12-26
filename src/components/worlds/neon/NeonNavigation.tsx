"use client";

import Link from "next/link";
import { ArrowUpRight, Compass, Globe2 } from "lucide-react";
import { NEON_DISTRICTS, type NeonDistrictId } from "./engine/config";

export function NeonNavigation({ activeId }: { activeId: NeonDistrictId }) {
  const active =
    NEON_DISTRICTS.find((district) => district.id === activeId) ?? NEON_DISTRICTS[0];

  return (
    <>
      <header className="neon-topbar">
        <a href="#neon-entrance" className="neon-brand" aria-label="Neon World entrance">
          <span className="neon-brand-mark" aria-hidden="true">
            SI
          </span>
          <span className="neon-brand-copy">
            <strong>T. M. SAIFUL ISLAM</strong>
            <small>NEON WORLD / NIGHT CYCLE</small>
          </span>
        </a>

        <div className="neon-topbar-center" aria-hidden="true">
          <span className="neon-topbar-dot" />
          MEGACITY GRID ONLINE
          <span className="neon-topbar-sep">/</span>
          SECTOR 05
        </div>

        <div className="neon-topbar-actions">
          <Link href="/worlds" className="neon-worlds-link">
            <Globe2 aria-hidden="true" />
            <span>Worlds</span>
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
      </header>

      <div className="neon-hud-bottom">
        <div className="neon-location" aria-live="polite">
          <span className="neon-location-eyebrow">
            <Compass aria-hidden="true" />
            DISTRICT {active.index} / 05
          </span>
          <strong className="neon-location-name">{active.name}</strong>
          <span className="neon-location-tag">{active.tagline}</span>
        </div>

        <nav className="neon-district-nav" aria-label="Neon World locations">
          {NEON_DISTRICTS.map((district) => {
            const isActive = district.id === active.id;
            return (
              <a
                key={district.id}
                href={`#${district.anchor}`}
                className={`neon-district-link${isActive ? " is-active" : ""}`}
                aria-current={isActive ? "location" : undefined}
                aria-label={`District ${district.number}: ${district.name}`}
              >
                <span className="neon-district-num">{district.number}</span>
                <span className="neon-district-label">{district.shortName}</span>
              </a>
            );
          })}
        </nav>
      </div>
    </>
  );
}
