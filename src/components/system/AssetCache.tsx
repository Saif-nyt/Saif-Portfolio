"use client";

import { useEffect } from "react";

/**
 * Registers the public-asset service worker in production only.
 *
 * The worker never handles navigations, API writes, contact data or any
 * authenticated response. It only makes hashed build assets and public
 * portfolio imagery available from Cache Storage on repeat visits.
 */
export function AssetCache() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
        // Private mode, disabled storage or an unsupported host: the site
        // works exactly as before, just without the extra cache.
      });
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}