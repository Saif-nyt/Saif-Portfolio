"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { JungleJourney } from "@/components/jungle/JungleJourney";
import { useGameMode } from "@/lib/mode";
import { variantFromPath } from "./variant";
import { EcosystemScene } from "./EcosystemScene";

/**
 * Forest World quick environment.
 *
 * The shared environment only mounts after the visitor explicitly chooses
 * Forest World, so Explore mode keeps its client-only 3D World
 * untouched. The home page runs the scroll-driven, multi-layer jungle
 * journey; every other quick route keeps the single photographic backdrop.
 * No WebGL, no layout shift.
 */
export function QuickEcosystem() {
  const [mode] = useGameMode();
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const active =
    mode === "quick" &&
    !isAdmin &&
    pathname !== "/neon" &&
    pathname !== "/worlds";
  const onJourney = active && pathname === "/";

  useEffect(() => {
    const root = document.documentElement;
    if (active) root.dataset.quickEcosystem = "on";
    else delete root.dataset.quickEcosystem;

    if (onJourney) root.dataset.jungleJourney = "on";
    else delete root.dataset.jungleJourney;

    return () => {
      delete root.dataset.quickEcosystem;
      delete root.dataset.jungleJourney;
    };
  }, [active, onJourney]);

  if (!active) return null;

  if (onJourney) return <JungleJourney />;

  return (
    <EcosystemScene
      variant={variantFromPath(pathname)}
      className="quick-ecosystem-portfolio"
    />
  );
}
