"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { useTheme } from "@/lib/theme";
import { ambientAudio, FILM_AUDIO, type AmbientAudioSnapshot } from "./audio";

const SERVER_SNAPSHOT: AmbientAudioSnapshot = {
  enabled: true,
  armed: true,
  volume: 0.65,
  source: "idle",
};

/**
 * Always-visible environment dock (quick-mode home):
 *  - Sound toggle: on by default, one click mutes / unmutes.
 *  - Volume slider (session-persisted, smoothly ramped).
 *
 * Sound is on by default; browsers require a user gesture before audible
 * playback, so the first pointerdown / key press anywhere outside the dock
 * starts the forest film audio automatically. Clicking the sound button before
 * that mutes instead. The dock keeps the player paused until a gesture and
 * suspends all sound when Forest World unmounts or the light theme is active.
 */
export function AmbienceControls() {
  const snap = useSyncExternalStore(
    ambientAudio.subscribe,
    ambientAudio.getSnapshot,
    () => SERVER_SNAPSHOT,
  );
  const [open, setOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);
  const light = useTheme() === "light";

  /* Restore session choice, warm on dock intent, suspend in light. */
  useEffect(() => {
    ambientAudio.restoreSession();
    // Warm Forest World audio without starting it. Browsers will start the
    // armed default-on ambience on the visitor's first interaction.
    if (document.documentElement.dataset.theme !== "light") {
      ambientAudio.prepareFilm();
    }
    // No background YouTube load on page load: the paused player is warmed
    // only when the visitor shows intent (hover/focus/touch on the sound
    // button) or on their first gesture through startEngine(). This keeps
    // Forest World's own asset load and hero animation free of third-party
    // network/main-thread work.
    const prepared = () => {
      if (document.documentElement.dataset.theme === "light") return;
      if (!ambientAudio.getSnapshot().enabled) return;
      ambientAudio.prepareFilm();
    };
    const btn = dockRef.current?.querySelector<HTMLElement>(".jj-dock-btn");
    btn?.addEventListener("pointerenter", prepared, { once: true });
    btn?.addEventListener("focus", prepared, { once: true });
    btn?.addEventListener("touchstart", prepared, { once: true, passive: true });
    return () => {
      btn?.removeEventListener("pointerenter", prepared);
      btn?.removeEventListener("focus", prepared);
      btn?.removeEventListener("touchstart", prepared);
      // Leaving Forest World (3D World / another route): stop and remove the
      // player completely so Forest World ambience never sounds in 3D World.
      ambientAudio.suspend();
      ambientAudio.teardownFilm();
    };
  }, []);

  /* Light theme has no dock: silence Forest World ambience and remove the player. */
  const wasLightRef = useRef(light);
  useEffect(() => {
    if (light) {
      ambientAudio.suspend();
      ambientAudio.teardownFilm();
      wasLightRef.current = true;
      return;
    }
    if (wasLightRef.current) {
      wasLightRef.current = false;
      const timer = window.setTimeout(() => ambientAudio.prepareFilm(), 400);
      return () => window.clearTimeout(timer);
    }
  }, [light]);

  /* Default-on sound starts on the first gesture outside the dock controls. */
  useEffect(() => {
    if (!snap.enabled || !snap.armed) return;
    const start = (event: Event) => {
      if (document.documentElement.dataset.theme === "light") return;
      const target = event.target as Element | null;
      if (target && typeof target.closest === "function" && target.closest(".jj-dock")) return;
      if (ambientAudio.getSnapshot().armed) ambientAudio.startEngine();
    };
    window.addEventListener("pointerdown", start, { capture: true, passive: true });
    window.addEventListener("keydown", start, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", start, { capture: true });
      window.removeEventListener("keydown", start, { capture: true });
    };
  }, [snap.enabled, snap.armed]);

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
  const playingSynth = snap.enabled && !snap.armed && snap.source !== "film";
  const label = !snap.enabled
    ? "Ambience off"
    : snap.armed
      ? "Sound on"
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
        className={`jj-dock-btn${playingFilm || playingSynth ? " is-on" : ""}${snap.armed ? " is-armed" : ""}`}
        aria-pressed={playingFilm || playingSynth}
        aria-label={snap.enabled ? "Mute forest ambience" : "Unmute forest ambience"}
        title={
          !snap.enabled
            ? "Sound is muted — click to play the forest film audio"
            : snap.armed
              ? "Sound is on by default — tap or press any key to start, or click to mute"
              : playingFilm
                ? "Forest film audio is on — click to mute"
                : "Forest ambience is on — click to mute"
        }
        onClick={() => {
          ambientAudio.setEnabled(!ambientAudio.getSnapshot().enabled);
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

      {open ? (
        <div id="jj-dock-volume" className="jj-dock-panel" role="group" aria-label="Ambience volume">
          <div className="jj-dock-panel-head">
            <span>
              {!snap.enabled
                ? "Ambience volume (muted)"
                : snap.armed
                  ? "Ambience volume (starts on first tap)"
                  : "Ambience volume"}
            </span>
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
                through the official YouTube player. Click the sound button to mute.
              </>
            ) : playingSynth ? (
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
            ) : snap.enabled ? (
              <>
                Sound is on by default — browsers need one tap or key press before audio can
                start. Interact with the page to play{" "}
                <a
                  className="jj-dock-panel-link"
                  href={FILM_AUDIO.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {FILM_AUDIO.author}’s “{FILM_AUDIO.title}”
                </a>{" "}
                via YouTube (with a live-synthesised forest fallback), or mute here.
              </>
            ) : (
              <>
                Sound is muted. Press the sound button to play{" "}
                <a
                  className="jj-dock-panel-link"
                  href={FILM_AUDIO.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {FILM_AUDIO.author}’s “{FILM_AUDIO.title}”
                </a>{" "}
                via YouTube, with a synthesised forest fallback if it can’t load.
              </>
            )}
          </p>
        </div>
      ) : null}
    </div>
  );
}
