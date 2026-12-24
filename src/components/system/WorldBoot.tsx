"use client";

import { useEffect } from "react";

/**
 * Hides the server-rendered boot veil only after the destination has painted:
 * the Quick rainforest once its background photograph is decoded, or the live
 * Three.js canvas for Explore. If WebGL is unavailable it reveals the server
 * fallback instead. The veil stays in React's tree; only a root data attribute
 * changes.
 */
export function WorldBoot() {
  useEffect(() => {
    const root = document.documentElement;
    if (window.location.pathname.startsWith("/admin")) {
      root.dataset.worldReady = "true";
      return () => {
        delete root.dataset.worldReady;
      };
    }
    if (
      window.location.pathname === "/neon" ||
      window.location.pathname === "/worlds"
    ) {
      root.dataset.worldReady = "true";
      return () => {
        delete root.dataset.worldReady;
      };
    }
    let mode = root.dataset.mode;
    try {
      const raw = window.localStorage.getItem("nebula:mode");
      const stored = raw ? JSON.parse(raw) : null;
      if (stored === "quick" || stored === "immersive") mode = stored;
    } catch {
      // keep the head-script value
    }

    const isQuick = mode === "quick";

    let webgl = false;
    if (!isQuick) {
      try {
        const canvas = document.createElement("canvas");
        webgl = Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
      } catch {
        webgl = false;
      }
    }

    let revealed = false;
    const cleanups: Array<() => void> = [];
    const stopWatching = () => {
      for (const cleanup of cleanups.splice(0)) cleanup();
    };
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      // Stop observing the whole document the moment the veil lifts; the
      // observer was only needed for this one hand-off.
      stopWatching();
      root.dataset.worldReady = "true";
    };

    if (!isQuick && !webgl) {
      requestAnimationFrame(reveal);
      return;
    }

    if (isQuick) {
      const painted = () => {
        const scene = document.querySelector<HTMLElement>(".quick-ecosystem-portfolio");
        return scene?.dataset.quickPainted === "true";
      };
      const revealWhenPainted = () => {
        if (!painted()) return;
        requestAnimationFrame(() => requestAnimationFrame(reveal));
      };
      const observer = new MutationObserver(revealWhenPainted);
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-quick-painted"],
      });
      revealWhenPainted();

      // A failed image decode or a stalled client bundle must still reveal
      // the server-rendered portfolio; the scene stays visible underneath.
      const timeout = window.setTimeout(reveal, 4500);
      cleanups.push(
        () => observer.disconnect(),
        () => window.clearTimeout(timeout),
      );
      return () => {
        stopWatching();
        delete root.dataset.worldReady;
      };
    }

    const selector = "main canvas";
    const revealWhenReady = () => {
      if (!document.querySelector(selector)) return;
      requestAnimationFrame(() => requestAnimationFrame(reveal));
    };

    const observer = new MutationObserver(revealWhenReady);
    observer.observe(document.body, { childList: true, subtree: true });
    revealWhenReady();

    // Safety valve: a failed dynamic import must never leave the portfolio
    // hidden behind the loading veil.
    const timeout = window.setTimeout(reveal, 8000);
    cleanups.push(
      () => observer.disconnect(),
      () => window.clearTimeout(timeout),
    );
    return () => {
      stopWatching();
      delete root.dataset.worldReady;
    };
  }, []);

  return null;
}
