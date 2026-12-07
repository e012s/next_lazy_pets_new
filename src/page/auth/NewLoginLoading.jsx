"use client";

import "./NewLoginLoading.css";
import appConfig from "../../../appconfig.json";
import { useEffect, useState, useSyncExternalStore } from "react";

const IMG = "/images/newlogin";

/** LD01 Loading — login only (useNewLogin). */
/** Min time on screen so the Motion timeline (0–1.3s) finishes. */
export const MIN_SPLASH_MS = 1800;
/** Fade-out when done. */
export const SPLASH_FADE_MS = 300;
/** Still loading after MIN_SPLASH_MS → change the hint every 0.6s. */
export const HINT_ROTATE_MS = 600;
/** Figma「載入提示備選」. */
export const LOADING_HINTS = ["準備緊你嘅接單工具…", "正在同步最新任務…", "好快就得…"];

/** `once` mode: set to `"1"` after LD01 finishes — same tab session skips on later /login visits. */
export const SPLASH_SESSION_KEY = "lp_splash_shown";
/** Capacitor launches at "/" and AuthGate client-redirects to /login — still counts as launch within this window. */
const LAUNCH_WINDOW_MS = 5000;

/** `appconfig.loginSplash`: `once` (default) | `always` (every cold load) | `off`. */
function loginSplashMode() {
  const mode = String(appConfig.loginSplash ?? "once").trim();
  if (mode === "off" || mode === "always") return mode;
  return "once";
}

function markSplashShownInSession() {
  if (loginSplashMode() !== "once") return;
  try {
    sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
  } catch {
    // storage blocked
  }
}

let playThisDocument = null;

function decidePlay() {
  if (playThisDocument !== null) return playThisDocument;

  const mode = loginSplashMode();
  if (mode === "off") {
    playThisDocument = false;
    return false;
  }

  if (mode === "once") {
    try {
      if (sessionStorage.getItem(SPLASH_SESSION_KEY) === "1") {
        playThisDocument = false;
        return false;
      }
    } catch {
      // fall through to launch heuristic
    }
  }

  const nav = performance.getEntriesByType?.("navigation")?.[0];
  const docPath = nav ? new URL(nav.name).pathname.replace(/\/+$/, "") : "";
  const launch = docPath === "/login" || performance.now() < LAUNCH_WINDOW_MS;
  playThisDocument = launch;
  return playThisDocument;
}

const subscribe = () => () => {};

const PRE_HYDRATION_GUARD = `try{if("${loginSplashMode()}"==="once"&&sessionStorage.getItem("${SPLASH_SESSION_KEY}")==="1"){var s=document.createElement("style");s.textContent=".nl-splash{display:none}";document.head.appendChild(s)}}catch(e){}`;

/** Page ready = window load (images / fonts / scripts) + web fonts ready. Resolves with ms since navigation start. */
function whenPageReady() {
  const loaded =
    document.readyState === "complete"
      ? Promise.resolve()
      : new Promise((resolve) => window.addEventListener("load", resolve, { once: true }));
  return loaded
    .then(() => document.fonts?.ready)
    .then(() => Math.round(performance.now()));
}

export default function NewLoginLoading() {
  const play = useSyncExternalStore(subscribe, decidePlay, () => true);
  const hydrating = useSyncExternalStore(subscribe, () => false, () => true);
  if (!play) return null;
  return <Splash guard={hydrating} />;
}

function Splash({ guard }) {
  const [phase, setPhase] = useState("show");
  const [hint, setHint] = useState(-1);

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const fade = reduced ? 0 : SPLASH_FADE_MS;
    const timers = [];
    let rotate = null;
    let ready = false;
    let minPassed = false;
    let cancelled = false;

    function finish() {
      if (!ready || !minPassed || cancelled) return;
      if (rotate) window.clearInterval(rotate);
      markSplashShownInSession();
      playThisDocument = false;
      setPhase("out");
      timers.push(window.setTimeout(() => setPhase("gone"), fade));
    }

    timers.push(
      window.setTimeout(() => {
        minPassed = true;
        if (!ready) {
          setHint(0);
          rotate = window.setInterval(() => setHint((i) => (i + 1) % LOADING_HINTS.length), HINT_ROTATE_MS);
        }
        finish();
      }, MIN_SPLASH_MS),
    );

    whenPageReady().then((ms) => {
      if (cancelled) return;
      ready = true;
      window.__lpLoginReadyMs = ms; // load time (ms since navigation start), for debugging
      finish();
    });

    return () => {
      cancelled = true;
      playThisDocument = false;
      timers.forEach((id) => window.clearTimeout(id));
      if (rotate) window.clearInterval(rotate);
    };
  }, []);

  if (phase === "gone") return null;
  return (
    <>
      {guard ? <script dangerouslySetInnerHTML={{ __html: PRE_HYDRATION_GUARD }} /> : null}
      <div
        aria-hidden
        className={`nl-splash fixed inset-0 z-[1000] overflow-hidden bg-[#12313f] ${phase === "out" ? " nl-splash--out" : ""}`}
      >
        <div className="relative h-full w-full">
          <div
            className="nl-splash-hero absolute left-1/2 size-[min(360px,92vw)] aspect-square max-h-[min(360px,46dvh)] -translate-x-1/2 -translate-y-1/2"
            style={{ top: "calc(364 / 812 * 100dvh)" }}
          >
            <div className="pointer-events-none absolute inset-0" aria-hidden>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="nl-splash-ring size-full rounded-full bg-white/[0.05]" />
              </div>
              <div className="absolute left-1/2 top-1/2 size-[72.22%] -translate-x-1/2 -translate-y-1/2">
                <span className="nl-splash-ring nl-splash-ring--mid block size-full rounded-full bg-white/[0.07]" />
              </div>
              <div className="absolute left-1/2 top-1/2 size-[47.22%] -translate-x-1/2 -translate-y-1/2">
                <span className="nl-splash-ring nl-splash-ring--inner block size-full rounded-full bg-white/[0.09]" />
              </div>
            </div>
            <div className="absolute left-1/2 top-1/2 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 -mt-[50px] flex-col items-center">
              <div className="flex h-[75px] w-[75px] shrink-0 translate-x-[8px] items-center justify-center">
                <img
                  src={`${IMG}/partner-logo.png`}
                  alt=""
                  className="nl-splash-logo max-h-full max-w-full object-contain object-center"
                />
              </div>
              <div className="nl-splash-pill mt-4 flex h-[21px] items-center justify-center">
                <span className="flex h-[21px] items-center rounded-[10px] bg-white px-2 text-[12px] leading-none text-[#0091b2]">
                  專家版
                </span>
              </div>
              <p className="nl-splash-tagline mt-[21px] whitespace-pre text-center text-[16px] font-bold leading-snug text-white">
                Lazy 專家　隨時隨地輕鬆接單
              </p>
            </div>
          </div>
          <div
            className="absolute inset-x-0 flex justify-center"
            style={{
              top: "min(calc(364 / 812 * 100dvh + min(360px, 92vw) * 0.5 + 116px), calc(100% - 83.684px - env(safe-area-inset-bottom, 0px)))",
            }}
          >
            <div className="relative flex gap-[10px]">
              <span className="nl-splash-dot size-[10px] rounded-full bg-white" />
              <span className="nl-splash-dot size-[10px] rounded-full bg-[#caeef7]" />
              <span className="nl-splash-dot size-[10px] rounded-full bg-white" />
              {hint >= 0 ? (
                <p key={hint} className="nl-splash-hint absolute top-[calc(100%+14px)] left-1/2 w-max -translate-x-1/2 text-[12px] leading-none text-white" aria-live="polite">
                  {LOADING_HINTS[hint]}
                </p>
              ) : null}
            </div>
          </div>
          <img src={`${IMG}/lazy-logo.png`} alt="Lazy" className="nl-splash-wordmark absolute right-5 bottom-[calc(24px+env(safe-area-inset-bottom,0px))] h-[33.684px] w-20" />
        </div>
      </div>
    </>
  );
}
