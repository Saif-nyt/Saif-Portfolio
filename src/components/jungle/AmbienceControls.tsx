"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ChevronDown, Volume2, VolumeX } from "lucide-react";
import { ambientAudio, FILM_AUDIO, type AmbientAudioSnapshot } from "./audio";

const SERVER_SNAPSHOT: AmbientAudioSnapshot = { enabled: false, armed: false, volume: 0.65, source: "idle" };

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
    // Warm the paused YouTube player once the visitor shows intent (pointer
    // near the dock or any first interaction) so the ambience click can start
    // playback inside the gesture. Nothing plays and no sound is requested.
    const btn = dockRef.current?.querySelector<HTMLElement>(".jj-dock-btn");
    const warm = () => ambientAudio.prepareFilm();
    btn?.addEventListener("pointerenter", warm, { once: true });
    btn?.addEventListener("focus", warm, { once: true });
    btn?.addEventListener("touchstart", warm, { once: true, passive: true });
    window.addEventListener("pointerdown", warm, { once: true, passive: true });
    return () => {
      btn?.removeEventListener("pointerenter", warm);
      btn?.removeEventListener("focus", warm);
      btn?.removeEventListener("touchstart", warm);
      window.removeEventListener("pointerdown", warm);
    };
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

  const playingFilm = snap.enabled && !snap.armed && snap.source === "film";
  const label = !snap.enabled
    ? "Ambience off"
    : snap.armed
      ? "Tap to start"
      : playingFilm
        ? "Forest film"
        : "Ambience on";
  const stateText = !snap.enabled ? "MUTED" : snap.armed ? "ARMED" : playingFilm ? "FILM" : "ON";

  return (
    <div
      ref={dockRef}
      className="jj-dock"
      role="region"
      aria-label="Environment controls"
      data-jj-audio-source={snap.source}
      data-jj-audio-state={!snap.enabled ? "off" : snap.armed ? "armed" : snap.source}
    >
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
            : snap.enabled && playingFilm
              ? "Forest film audio is on — click to mute"
              : snap.enabled
                ? "Sound is on — click to mute"
                : "Sound is off — click to play the forest film audio"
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
          {stateText}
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
            {playingFilm ? (
              <>
                Streaming <em>{FILM_AUDIO.title}</em> by{" "}
                <a
                  className="jj-dock-panel-link"
                  href={FILM_AUDIO.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {FILM_AUDIO.author}
                </a>{" "}
                through the official YouTube player. No autoplay — sound only starts from your click.
              </>
            ) : snap.enabled && !snap.armed ? (
              <>
                The film stream could not start, so the synthesised forest soundscape (wind,
                waterfall, fire, birds) is playing instead.{" "}
                <a
                  className="jj-dock-panel-link"
                  href={FILM_AUDIO.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Watch “{FILM_AUDIO.title}” on YouTube
                </a>
                .
              </>
            ) : (
              <>
                Plays the nature sounds from{" "}
                <a
                  className="jj-dock-panel-link"
                  href={FILM_AUDIO.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {FILM_AUDIO.author}’s “{FILM_AUDIO.title}”
                </a>{" "}
                via YouTube, with a live-synthesised forest fallback. No autoplay.
              </>
            )}
          </p>
        </div>
      ) : null}
    </div>
  );
}
