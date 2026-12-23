"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ChevronDown, Volume2, VolumeX } from "lucide-react";
import { ambientAudio, type AmbientAudioSnapshot } from "./audio";

const SERVER_SNAPSHOT: AmbientAudioSnapshot = { enabled: false, armed: false, volume: 0.65 };

/**
 * Always-visible environment dock (quick-mode home):
 *  - Ambience toggle with clearly distinct muted / on / armed states
 *  - Volume slider (session-persisted, smoothly ramped)
 *  - "Skip intro" jump to the Portfolio Sanctuary for visitors who want the
 *    content immediately.
 * Audio only starts from an explicit gesture.
 */
export function AmbienceControls() {
  const snap = useSyncExternalStore(
    ambientAudio.subscribe,
    ambientAudio.getSnapshot,
    () => SERVER_SNAPSHOT,
  );
  const [open, setOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ambientAudio.restoreSession();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const label = !snap.enabled ? "Ambience off" : snap.armed ? "Tap to start" : "Ambience on";

  return (
    <div ref={dockRef} className="jj-dock" role="region" aria-label="Environment controls">
      <button
        type="button"
        className={`jj-dock-btn${snap.enabled && !snap.armed ? " is-on" : ""}${snap.armed ? " is-armed" : ""}`}
        aria-pressed={snap.enabled && !snap.armed}
        aria-label={
          !snap.enabled
            ? "Play forest ambience"
            : snap.armed
              ? "Start forest ambience"
              : "Mute forest ambience"
        }
        title={
          snap.enabled && snap.armed
            ? "Sound is ready — click to start the forest ambience"
            : snap.enabled
              ? "Sound is on — click to mute"
              : "Sound is off — click to enable ambience"
        }
        onClick={() => {
          // If a previous session left sound armed, this explicit click starts
          // it; otherwise toggle the ambience on or off.
          const cur = ambientAudio.getSnapshot();
          if (cur.enabled && cur.armed) ambientAudio.startEngine();
          else ambientAudio.setEnabled(!cur.enabled);
        }}
      >
        {snap.enabled ? (
          <Volume2 className="h-4 w-4" aria-hidden="true" />
        ) : (
          <VolumeX className="h-4 w-4" aria-hidden="true" />
        )}
        <span className="jj-dock-label">{label}</span>
        <span className="jj-dock-state" aria-hidden="true">
          {!snap.enabled ? "MUTED" : snap.armed ? "ARMED" : "ON"}
        </span>
      </button>

      <button
        type="button"
        className="jj-dock-more"
        aria-label="Ambience volume"
        aria-expanded={open}
        aria-controls="jj-dock-volume"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="sr-only">Volume</span>
        <span className="jj-dock-bars" aria-hidden="true">
          <i style={{ height: `${Math.max(15, snap.volume * 100)}%` }} />
        </span>
      </button>

      <a
        className="jj-dock-skip"
        href="#journey-sanctuary"
        title="Skip the forest introduction and jump to the Portfolio Sanctuary"
      >
        Skip intro
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      </a>

      {open ? (
        <div id="jj-dock-volume" className="jj-dock-panel" role="group" aria-label="Ambience volume">
          <div className="jj-dock-panel-head">
            <span>{snap.enabled && !snap.armed ? "Ambience volume" : "Ambience volume (sound off)"}</span>
            <span className="tabular-nums">{Math.round(snap.volume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(snap.volume * 100)}
            aria-label="Ambience volume"
            onChange={(e) => ambientAudio.setVolume(Number(e.target.value) / 100)}
          />
          <p className="jj-dock-panel-note">
            Synthesised live in your browser: wind, forest, waterfall, temple fire and birds. No
            recordings, no autoplay.
          </p>
        </div>
      ) : null}
    </div>
  );
}
