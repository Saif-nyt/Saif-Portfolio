"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { WorldShell } from "@/components/world/WorldShell";

const ArrivalScene = dynamic(
  () => import("@/components/world/arrival/ArrivalScene").then((mod) => mod.ArrivalScene),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-live="polite"
        className="absolute inset-0 z-30 grid place-items-center bg-bgdeep/80"
      >
        <span className="rounded-full border border-line bg-bgdeep/90 px-4 py-2 font-mono text-[0.58rem] tracking-[0.18em] text-dim uppercase backdrop-blur-md">
          Preparing the 3D world…
        </span>
      </div>
    ),
  },
);

export function ArrivalLocation({ fallback }: { fallback: ReactNode }) {
  return (
    <WorldShell locationId="arrival" accent="#63f5e7" fallbackContent={fallback}>
      <ArrivalScene />
    </WorldShell>
  );
}
