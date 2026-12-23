"use client";

import { Leaf } from "lucide-react";
import { forestWorld } from "./world";

/**
 * Accessible, non-blocking interaction for the Guardian encounter. Lives inside
 * the encounter beat on the page, so it scrolls away with the moment instead
 * of hanging over portfolio content. Tapping the guardian itself or pressing
 * this button produces the same acknowledgement.
 */
export function GuardianCue() {
  return (
    <button
      type="button"
      className="jj-guardian-cue"
      aria-label="Acknowledge the Forest Guardian"
      onClick={() => forestWorld.emit("guardian-ack", { strength: 1 })}
    >
      <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Acknowledge the guardian</span>
    </button>
  );
}
