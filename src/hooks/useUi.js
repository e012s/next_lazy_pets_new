"use client";

import { usePathname } from "next/navigation";
import { normalizePathname, readAppPathname } from "@/services/functionService";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import appConfig from "../../appconfig.json";

/* ── useAppPathname ── */

/** Cap static export uses `trailingSlash` — compare routes against this, not raw `usePathname()`. */
export function useAppPathname() {
  const fromRouter = normalizePathname(usePathname());
  if (fromRouter) return fromRouter;
  return typeof window !== "undefined" ? readAppPathname() : "";
}

/* ── useLockBodyScroll ── */

/** Prevent page scroll behind full-screen overlays (sheet, photo browser, etc.). */
export function useLockBodyScroll(locked) {
  useEffect(() => {
    if (!locked) return;

    const scrollY = window.scrollY;
    const { overflow, position, top, left, right, width } = document.body.style;

    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";

    return () => {
      document.body.style.overflow = overflow;
      document.body.style.position = position;
      document.body.style.top = top;
      document.body.style.left = left;
      document.body.style.right = right;
      document.body.style.width = width;
      window.scrollTo(0, scrollY);
    };
  }, [locked]);
}

/* ── useIsClient：取代 useState(false)+useEffect(setMounted(true)) ── */

const noopSubscribe = () => () => {};

export function useIsClient() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/* ── useMinimumLoading ── */

function loadingMinMsFromConfig() {
  const n = appConfig.loadingMinMs;
  if (typeof n === "number" && Number.isFinite(n) && n >= 0) return n;
  return 1000;
}

export const MIN_LOADING_MS = loadingMinMsFromConfig();

export function useMinimumLoading(active, minMs = MIN_LOADING_MS) {
  const [visible, setVisible] = useState(active);
  const startedAtRef = useRef(null);

  if (active && !visible) setVisible(true);

  useEffect(() => {
    if (active) {
      startedAtRef.current = Date.now();
      return;
    }

    if (startedAtRef.current === null) return;

    const elapsed = Date.now() - startedAtRef.current;
    const remaining = minMs - elapsed;

    if (remaining <= 0) {
      startedAtRef.current = null;
      setVisible(false);
      return;
    }

    const id = window.setTimeout(() => {
      startedAtRef.current = null;
      setVisible(false);
    }, remaining);

    return () => window.clearTimeout(id);
  }, [active, minMs]);

  return visible;
}

export function ensureMinLoadingMs(startedAt, minMs = MIN_LOADING_MS) {
  if (startedAt == null) return Promise.resolve();
  const remaining = minMs - (Date.now() - startedAt);
  if (remaining <= 0) return Promise.resolve();
  return new Promise((resolve) => window.setTimeout(resolve, remaining));
}
