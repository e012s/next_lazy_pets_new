import { Capacitor } from "@capacitor/core";
import appConfig from "../../appconfig.json";

/* ── capacitorApp ── */

/** Native shell loads static `out/` and talks to workspace directly (no remote Next URL). */
export function isCapacitorApp() {
  return typeof window !== "undefined" && Capacitor.isNativePlatform();
}

/* ── workspaceToken ── */

/** Same name as HttpOnly cookie (`lp_workspace_token`) on Web BFF. */
export const WORKSPACE_TOKEN_KEY = "lp_workspace_token";

/** Pre-Preferences native builds used `localStorage` key `token`. */
export const LEGACY_TOKEN_STORAGE_KEY = "token";

/* ── pushDeviceToken ── */

const STORAGE_KEY = "lp_push_device_token";

export function loadBoundPushToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(STORAGE_KEY);
}

export function saveBoundPushToken(token) {
  if (typeof window === "undefined" || !token) return;
  window.localStorage.setItem(STORAGE_KEY, String(token));
}

export function clearBoundPushToken() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

/* ── expertCategories ── */

const KEY = "expertRegisteredCategories";

/** @returns {("pet" |"repair")[]} */
export function loadRegisteredCategories() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry) => entry === "pet" || entry === "repair");
  } catch {
    return [];
  }
}

/** @param {"pet" |"repair"} category */
export function addRegisteredCategory(category) {
  if (typeof window === "undefined") return loadRegisteredCategories();
  const next = new Set(loadRegisteredCategories());
  if (category === "pet" || category === "repair") next.add(category);
  const list = [...next];
  window.localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function clearRegisteredCategories() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}

/* ── preferences ── */

function isNative() {
  return typeof window !== "undefined" && Capacitor.isNativePlatform();
}

async function preferences() {
  const { Preferences } = await import("@capacitor/preferences");
  return Preferences;
}

async function removeWorkspaceTokenFromPreferences() {
  if (!isNative()) return;
  try {
    const Preferences = await preferences();
    await Preferences.remove({ key: WORKSPACE_TOKEN_KEY });
  } catch {
    // plugin unavailable (e.g. web build in browser)
  }
}

/**
 * Web: always null (token stays in HttpOnly cookie via BFF).
 * Native: `@capacitor/preferences` (`lp_workspace_token`).
 */
export async function loadToken() {
  if (typeof window === "undefined" || !isNative()) return null;

  const Preferences = await preferences();
  const { value } = await Preferences.get({ key: WORKSPACE_TOKEN_KEY });
  if (value) return value;

  const legacy = window.localStorage.getItem(LEGACY_TOKEN_STORAGE_KEY);
  if (!legacy) return null;

  await Preferences.set({ key: WORKSPACE_TOKEN_KEY, value: legacy });
  window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  return legacy;
}

/** Web: no-op. Native: Preferences only (never expose token to web storage). */
export async function saveToken(token) {
  if (typeof window === "undefined" || !isNative()) return;

  const Preferences = await preferences();
  if (token == null || token === "") {
    await Preferences.remove({ key: WORKSPACE_TOKEN_KEY });
    window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
    return;
  }
  await Preferences.set({ key: WORKSPACE_TOKEN_KEY, value: String(token) });
  window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
}

export function loadLocale() {
  if (typeof window === "undefined") return "cn";
  return window.localStorage.getItem("lng") ?? "cn";
}

export function saveLocale(locale) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("lng", locale ?? "cn");
}

function globalDataStorageKey() {
  const prefix = String(appConfig.storagePrefix ?? "lazy_pets").trim() || "lazy_pets";
  return `global_data_${prefix}`;
}

let globalPersistAllowed = true;

export function setGlobalPersistAllowed(allowed) {
  globalPersistAllowed = Boolean(allowed);
}

export function saveGlobalData(data) {
  if (typeof window === "undefined" || data == null || !globalPersistAllowed) return;
  try {
    window.localStorage.setItem(globalDataStorageKey(), JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export function loadGlobalData() {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(globalDataStorageKey());
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function deleteGlobalData() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(globalDataStorageKey());
}

export async function saveUser(user) {
  if (typeof window === "undefined") return;
  if (user == null) {
    window.localStorage.removeItem("user");
    return;
  }
  window.localStorage.setItem("user", JSON.stringify(user));
}

export async function loadUser() {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem("user");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function deleteUser() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem("user");
}

export async function deleteToken() {
  await saveToken(null);
  await deleteUser();
}

/** Clears native Preferences token and legacy localStorage keys. */
export async function clearAuthStorage() {
  if (typeof window === "undefined") return;
  setGlobalPersistAllowed(false);
  await removeWorkspaceTokenFromPreferences();
  window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  window.localStorage.removeItem("user");
  deleteGlobalData();
  clearRegisteredCategories();
  clearBoundPushToken();
}
