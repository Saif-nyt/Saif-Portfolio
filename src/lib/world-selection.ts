"use client";

import { readJson, writeJson } from "@/lib/storage";
import type { WorldId } from "@/lib/worlds/registry";

export const WORLD_SELECTION_CHANGE_EVENT = "nebula:world-selection-change";
const WORLD_SELECTION_KEY = "selected-world";

export function readSelectedWorld(): WorldId | null {
  const value = readJson<WorldId | null>(WORLD_SELECTION_KEY, null);
  return value ?? null;
}

export function setSelectedWorld(worldId: WorldId): void {
  writeJson(WORLD_SELECTION_KEY, worldId);
  document.documentElement.dataset.world = worldId;
  window.dispatchEvent(new CustomEvent(WORLD_SELECTION_CHANGE_EVENT));
}
