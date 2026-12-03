"use client";

import { useCallback, useEffect, useState } from "react";

export type ResourceStatus = "loading" | "ready" | "error";

export interface Resource<T> {
  data: T[];
  status: ResourceStatus;
  /** Re-runs the request — used by error/retry states. */
  reload: () => void;
}

export interface ProjectSummary {
  slug: string;
  index?: string;
  title: string;
  category: string;
  categoryLabel?: string;
  stack?: string[];
  summary: string;
  image?: string | null;
  liveUrl?: string | null;
  githubUrl?: string | null;
  kind?: string;
  accent?: string;
  tools?: string[];
  services?: string[];
  role?: string;
  problem?: string;
  results?: string | null;
}

export interface ArticleSummary {
  slug: string;
  title: string;
  excerpt?: string;
  summary?: string;
  description?: string;
  date?: string;
  readingTime?: string;
  category?: string;
  status?: string;
}

/**
 * Client-side content fetchers for the3D location scenes. The conventional
 * pages still server-render the same data; these hooks only run inside the
 * explore-mode canvas so they never block first paint.
 *
 * Every list endpoint answers `{ items, pagination }` — read `items` first
 * and fall back to legacy collection keys so a shape change can never leave
 * a scene silently empty.
 */
function pickList<T>(data: unknown, key: string): T[] {
  if (Array.isArray(data)) return data as T[];
  const record = data as Record<string, unknown> | null;
  const items = record?.items ?? record?.[key];
  return Array.isArray(items) ? (items as T[]) : [];
}

/**
 * Module-level cache for the world's content endpoints. Several overlays and
 * scenes can mount at the same moment (the Vault exhibit and the collection
 * drawer both need projects, for example), and the quick portfolio never needs
 * a fetch at all. Sharing the promise and a short-lived cache means one request
 * per endpoint instead of one per consumer.
 */
const RESOURCE_TTL_MS = 30_000;
type ResourceRegistry = {
  cache: Map<string, { payload: unknown; at: number }>;
  inFlight: Map<string, Promise<unknown>>;
};

// A global registry (rather than module-local maps) survives Turbopack
// splitting the hook across chunks, so two scenes mounting together still
// share one request instead of racing each other.
const globalScope = globalThis as typeof globalThis & {
  __nebulaResourceRegistry?: ResourceRegistry;
};
const registry = (globalScope.__nebulaResourceRegistry ??= {
  cache: new Map(),
  inFlight: new Map(),
});

function fetchJson(url: string, bust = false): Promise<unknown> {
  if (bust) registry.cache.delete(url);

  const cached = registry.cache.get(url);
  if (cached && Date.now() - cached.at < RESOURCE_TTL_MS) {
    return Promise.resolve(cached.payload);
  }

  const existing = registry.inFlight.get(url);
  if (existing) return existing;

  const request = fetch(url)
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
    .then((payload: unknown) => {
      registry.cache.set(url, { payload, at: Date.now() });
      return payload;
    })
    .finally(() => {
      registry.inFlight.delete(url);
    });

  registry.inFlight.set(url, request);
  return request;
}

/**
 * Shared client fetch with an explicit lifecycle so scenes can distinguish
 * "still loading", "loaded but empty" and "failed" instead of silently
 * rendering an empty room. `key` is the legacy collection key some endpoints
 * used before the `{ items }` shape. `enabled` (default true) defers the
 * request until an overlay or scene actually needs the data.
 */
function useResource<T>(url: string, key: string, enabled = true): Resource<T> {
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<{
    requestKey: string;
    data: T[];
    status: "ready" | "error";
  } | null>(null);

  const requestKey = `${url}::${key}::${nonce}`;
  // Derived state: a changed request key is "loading" without writing state
  // during an effect. Closing a drawer (enabled=false) never leaves a spinner
  // behind because it immediately reports ready.
  const status: ResourceStatus = !enabled
    ? "ready"
    : result?.requestKey === requestKey
      ? result.status
      : "loading";
  const data = result?.requestKey === requestKey ? result.data : [];

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetchJson(url, nonce > 0)
      .then((payload) => {
        if (cancelled) return;
        setResult({ requestKey, data: pickList<T>(payload, key), status: "ready" });
      })
      .catch(() => {
        if (!cancelled) setResult({ requestKey, data: [], status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [url, key, nonce, enabled, requestKey]);

  const reload = useCallback(() => {
    setNonce((value) => value + 1);
  }, []);

  return { data, status, reload };
}

export function useProjectsResource(enabled = true): Resource<ProjectSummary> {
  return useResource<ProjectSummary>("/api/projects?limit=24", "projects", enabled);
}

/** Convenience array-only view (kept for scenes that don't need status). */
export function useProjects(): ProjectSummary[] {
  return useProjectsResource().data;
}

export function useArticles(): ArticleSummary[] {
  return useArticlesResource().data;
}

export function useArticlesResource(): Resource<ArticleSummary> {
  return useResource<ArticleSummary>("/api/articles", "articles");
}

export function useServices(): Array<{
  slug: string;
  number?: string;
  title: string;
  short?: string;
  description?: string;
  deliverables?: Array<{ title: string; items: string[] }>;
}> {
  return useResource<{
    slug: string;
    number?: string;
    title: string;
    short?: string;
    description?: string;
    deliverables?: Array<{ title: string; items: string[] }>;
  }>("/api/services", "services").data;
}
