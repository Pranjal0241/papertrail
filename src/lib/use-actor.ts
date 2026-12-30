"use client";

import { useSyncExternalStore } from "react";

/**
 * "Who is making this change?" — a typed name, no login.
 * Kept in localStorage and shared across components and tabs.
 */

const STORAGE_KEY = "papertrail.actor";
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function getSnapshot(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function getServerSnapshot(): string {
  return "";
}

export function setActor(value: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Storage can be blocked (private mode); the name still works for this page view.
  }
  for (const listener of listeners) listener();
}

export function useActor(): [string, (value: string) => void] {
  const actor = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return [actor, setActor];
}
