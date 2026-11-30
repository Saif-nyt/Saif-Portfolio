"use client";

import dynamic from "next/dynamic";
import { useGameMode } from "@/lib/mode";

/**
 * Loads the WebGL alien backdrop only when the visitor is in the 2D (quick)
 * experience, so explore-mode routes never download the Three.js scene bundle.
 */
const AlienBackdrop = dynamic(
  () => import("./alien/AlienBackdrop").then((mod) => mod.AlienBackdrop),
  { ssr: false, loading: () => null },
);

export function AlienBackdropMount() {
  const [mode] = useGameMode();
  if (mode !== "quick") return null;
  return <AlienBackdrop />;
}