"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, Compass, LockKeyhole } from "lucide-react";
import { setStoredMode } from "@/lib/mode";
import {
  readSelectedWorld,
  setSelectedWorld,
  WORLD_SELECTION_CHANGE_EVENT,
} from "@/lib/world-selection";
import { WORLD_REGISTRY, type PortfolioWorld, type WorldId } from "@/lib/worlds/registry";

function subscribeWorldSelection(callback: () => void) {
  window.addEventListener(WORLD_SELECTION_CHANGE_EVENT, callback);
  return () => window.removeEventListener(WORLD_SELECTION_CHANGE_EVENT, callback);
}

function getPreviewStyle(world: PortfolioWorld) {
  if (!world.previewImage) return undefined;
  return { "--world-preview": `url("${world.previewImage}")` } as CSSProperties;
}

interface WorldSelectionGridProps {
  standalone?: boolean;
  onSelected?: (world: PortfolioWorld) => void;
}

export function WorldSelectionGrid({
  standalone = false,
  onSelected,
}: WorldSelectionGridProps) {
  const router = useRouter();
  const [selected, setSelected] = useState<WorldId | null>(null);

  const choose = useCallback(
    (world: PortfolioWorld) => {
      if (world.status !== "available" || !world.route || selected) return;
      setSelected(world.id);
      setSelectedWorld(world.id);
      onSelected?.(world);

      if (world.id === "forest") setStoredMode("quick");
      if (world.id === "three-d") setStoredMode("immersive");
      if (world.route !== "/") router.push(world.route);
      else router.push("/");

      if (standalone) window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [onSelected, router, selected, standalone],
  );

  return (
    <div className="world-select-grid" role="list" aria-label="Available portfolio worlds">
      {WORLD_REGISTRY.map((world, index) => {
        const comingSoon = world.status === "coming-soon";
        return (
          <article
            key={world.id}
            role="listitem"
            className={`world-select-card world-select-card--${world.theme}`}
            style={getPreviewStyle(world)}
          >
            <div className="world-select-card-preview" aria-hidden="true">
              {world.previewImage ? <span className="world-select-card-image" /> : null}
              <span className="world-select-card-grid" />
              <span className="world-select-card-orbit" />
              {comingSoon ? (
                <span className="world-select-card-lock">
                  <LockKeyhole aria-hidden="true" />
                </span>
              ) : (
                <span className="world-select-card-index">{String(index + 1).padStart(2, "0")}</span>
              )}
            </div>
            <div className="world-select-card-content">
              <div>
                <p className="world-select-card-kicker">
                  {comingSoon ? "Future experience" : "Available now"}
                </p>
                <h3>{world.name}</h3>
                <p>{world.description}</p>
              </div>
              {comingSoon ? (
                <button type="button" className="world-select-card-button" disabled>
                  <span>Coming Soon</span>
                  <LockKeyhole className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="world-select-card-button"
                  onClick={() => choose(world)}
                  aria-label={`Explore ${world.name}`}
                >
                  <span>Explore</span>
                  {world.id === "three-d" ? (
                    <Compass className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function EntryExperience() {
  const pathname = usePathname();
  const selectedWorld = useSyncExternalStore(
    subscribeWorldSelection,
    readSelectedWorld,
    () => null,
  );
  const gateRef = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);

  const visible = pathname === "/" && selectedWorld === null;

  useEffect(() => {
    if (!visible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => gateRef.current?.focus(), 80);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      ref={gateRef}
      className={`world-select-gate${leaving ? " is-leaving" : ""}`}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      aria-labelledby="world-select-title"
      aria-describedby="world-select-description"
    >
      <div className="world-select-backdrop" aria-hidden="true" />
      <header className="world-select-header">
        <div className="world-select-brand">
          <span>SI</span>
          <div>
            <strong>T. M. SAIFUL ISLAM</strong>
            <p>Digital portfolio</p>
          </div>
        </div>
        <p className="world-select-coordinate">WORLD SELECT / 001</p>
      </header>

      <main className="world-select-main">
        <div className="world-select-intro">
          <p className="world-select-eyebrow">
            <span aria-hidden="true" />
            Choose an experience
          </p>
          <h1 id="world-select-title">Enter the world that fits your moment.</h1>
          <p id="world-select-description">
            Explore the portfolio through a cinematic, immersive or futuristic experience.
            Every available world shares the same work, content and contact system.
          </p>
        </div>
        <WorldSelectionGrid
          onSelected={() => setLeaving(true)}
        />
      </main>

      <footer className="world-select-footer">
        <span>EST. 2021 · DHAKA, BD</span>
        <span>Select a world to continue</span>
      </footer>
    </div>
  );
}
