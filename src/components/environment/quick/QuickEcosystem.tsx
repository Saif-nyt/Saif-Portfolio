"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useGameMode } from "@/lib/mode";
import { variantFromPath } from "./variant";
import { EcosystemScene } from "./EcosystemScene";

/**
 * Quick (2D) mode environment.
 *
 * The shared SVG ecosystem only mounts after the visitor explicitly chooses
 * the 2D portfolio, so Explore mode keeps its client-only Three.js world
 * untouched. The artwork is decorative, deterministic and CSS-animated — no
 * WebGL, no layout shift.
 */
export function QuickEcosystem() {
  const [mode] = useGameMode();
  const pathname = usePathname();
  const active = mode === "quick";

  useEffect(() => {
    const root = document.documentElement;
    if (active) root.dataset.quickEcosystem = "on";
    else delete root.dataset.quickEcosystem;
    return () => {
      delete root.dataset.quickEcosystem;
    };
  }, [active]);

  if (!active) return null;

  return (
    <EcosystemScene
      variant={variantFromPath(pathname)}
      className="quick-ecosystem-portfolio"
    />
  );
}