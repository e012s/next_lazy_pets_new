"use client";

import "./NewLoginLoading.css";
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

/** Play once per app launch: not after logout / in-app navigation back to /login, not on reload in the same session. */
export const SPLASH_SESSION_KEY = "lp_splash_shown";
/** Capacitor launches at "/" and AuthGate client-redirects to /login — still counts as launch within this window. */
const LAUNCH_WINDOW_MS = 5000;

/** Decided once per document; cleared to false when the splash ends so later visits to /login skip it. */
let playThisDocument = null;

function decidePlay() {
  if (playThisDocument !== null) return playThisDocument;
  let shown = false;
  try {
    shown = sessionStorage.getItem(SPLASH_SESSION_KEY) === "1";
    sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
  } catch {
    // storage blocked: fall back to launch detection only
  }
  const nav = performance.getEntriesByType?.("navigation")?.[0];
  const docPath = nav ? new URL(nav.name).pathname.replace(/\/+$/, "") : "";
  const launch = docPath === "/login" || performance.now() < LAUNCH_WINDOW_MS;
  playThisDocument = !shown && launch;
  return playThisDocument;
}

const subscribe = () => () => {};

/** Runs before hydration on a full load: hide the server-rendered splash if it already played this session. */
const PRE_HYDRATION_GUARD = `try{if(sessionStorage.getItem("${SPLASH_SESSION_KEY}")==="1"){var s=document.createElement("style");s.textContent=".nl-splash{display:none}";document.head.appendChild(s)}}catch(e){}`;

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
  const [hint, setHint] = useState(0);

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
      playThisDocument = false;
      setPhase("out");
      timers.push(window.setTimeout(() => setPhase("gone"), fade));
    }

    timers.push(
      window.setTimeout(() => {
        minPassed = true;
        if (!ready) {
          // Loading longer than the min: rotate hints every 0.6s until ready.
          setHint(1);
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
      className={`nl-splash fixed inset-0 z-[1000] overflow-hidden bg-[#0091b2]${phase === "out" ? " nl-splash--out" : ""}`}
    >
      <div className="relative mx-auto h-full w-[375px] max-w-full">
        <span className="nl-splash-ring absolute left-[7.5px] top-[140px] size-[360px] rounded-full bg-white/[0.05]" />
        <span className="nl-splash-ring absolute left-[57.5px] top-[190px] size-[260px] rounded-full bg-white/[0.07]" />
        <span className="nl-splash-ring absolute left-[102.5px] top-[235px] size-[170px] rounded-full bg-white/[0.09]" />
        <div className="absolute inset-x-0 top-[244px] flex flex-col items-center gap-4">
          <img src={`${IMG}/logo-lg.png`} alt="Lazy" className="nl-splash-logo h-[76.8px] w-[182.4px]" />
          <span className="nl-splash-pill flex">
            <span className="rounded-[10px] bg-white px-2 py-[2px] text-[12px] leading-[17px] text-[#0091b2]">專家版</span>
          </span>
          <p className="nl-splash-tagline whitespace-pre text-[16px] font-bold leading-[23px] text-white">Lazy 專家　隨時隨地輕鬆接單</p>
        </div>
        <div className="absolute inset-x-0 top-[660px] flex flex-col items-center gap-[14px]">
          <div className="flex gap-[10px]">
            <span className="nl-splash-dot size-[10px] rounded-full bg-white" />
            <span className="nl-splash-dot size-[10px] rounded-full bg-[#caeef7]" />
            <span className="nl-splash-dot size-[10px] rounded-full bg-white" />
          </div>
          <p key={hint} className="nl-splash-hint text-[12px] leading-[17px] text-white" aria-live="polite">
            {LOADING_HINTS[hint]}
          </p>
        </div>
      </div>
    </div>
    </>
  );
}
