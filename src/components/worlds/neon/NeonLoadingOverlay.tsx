"use client";

import { LoaderCircle } from "lucide-react";

export function NeonLoadingOverlay({
  label,
  status,
}: {
  label: string;
  status: "loading" | "fallback";
}) {
  if (status === "fallback") return null;
  return (
    <div className="neon-loading" role="status" aria-live="polite">
      <div className="neon-loading-frame">
        <span className="neon-loading-mark" aria-hidden="true">
          SI
        </span>
        <p className="neon-loading-kicker">NEON WORLD / CITY BOOT</p>
        <p className="neon-loading-title">Entering the megacity</p>
        <p className="neon-loading-step">
          <LoaderCircle className="neon-spin" aria-hidden="true" />
          {label}
        </p>
        <span className="neon-loading-line" aria-hidden="true" />
      </div>
    </div>
  );
}
