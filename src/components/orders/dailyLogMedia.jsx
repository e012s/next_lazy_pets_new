"use client";

import { useRef, useState } from "react";

export const videoRe = /\.(mov|mp4|webm|m4v)(\?|$)/i;

/** `0:16`, `1:05`, or `1:02:03` when >= 1 hour. */
export function formatVideoDuration(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n < 0) return "";
  const total = Math.round(n);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${s}`;
  return `${m}:${s}`;
}

/** Accept a preformatted `0:16` string, or seconds as a number / numeric string. */
export function durationLabel(value) {
  if (value == null || value === "") return "";
  if (typeof value === "string") {
    const s = value.trim();
    if (!s) return "";
    if (/^\d+:\d{2}(:\d{2})?$/.test(s)) return s;
    const asNum = Number(s);
    if (Number.isFinite(asNum)) return formatVideoDuration(asNum);
    return s;
  }
  return formatVideoDuration(value);
}

/** @param {Array<{ src?: string; type?: string }>} media */
export function mediaItemSources(media) {
  return (media ?? []).map((m) => m.src).filter(Boolean);
}

/** Inline muted video loads metadata so the tile shows a frame before opening the browser. */
export function VideoThumbnail({ src, duration, playIconClass = "size-10" }) {
  const videoRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const provided = durationLabel(duration);
  const [meta, setMeta] = useState({ src: "", label: "" });
  const label = provided || (meta.src === src ? meta.label : "");

  function applyMeta(el) {
    if (!el) return;
    try {
      const t = Number.isFinite(el.duration) && el.duration > 0 ? Math.min(0.05, el.duration * 0.01) : 0.01;
      if (el.currentTime < t) el.currentTime = t;
    } catch {
      /* ignore seek errors before metadata */
    }
    if (provided) return;
    const text = formatVideoDuration(el.duration);
    if (text) setMeta({ src, label: text });
  }

  return (
    <>
      {!failed ? (
        <video
          ref={videoRef}
          src={src}
          muted
          playsInline
          preload="metadata"
          aria-hidden
          onLoadedMetadata={(e) => applyMeta(e.currentTarget)}
          onLoadedData={(e) => applyMeta(e.currentTarget)}
          onDurationChange={(e) => applyMeta(e.currentTarget)}
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 bg-[#4d5257]" aria-hidden />
      )}
      <span className="absolute inset-0 bg-black/20" aria-hidden />
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span
          className={`flex ${playIconClass} items-center justify-center rounded-full bg-white/90 shadow-sm`}
        >
          <i className="f7-icons size-5 text-[#4d5257]" aria-hidden>
            play_fill
          </i>
        </span>
      </span>
      {label ? (
        <span className="pointer-events-none absolute right-1 bottom-1 rounded-full bg-brand px-1.5 py-0.5 text-[11px] font-medium leading-none tabular-nums text-white">
          {label}
        </span>
      ) : null}
    </>
  );
}

export function MediaTile({ item, sources, index, onOpen, className = "" }) {
  const isVideo = item.type === "video" || videoRe.test(item.src ?? "");
  const sourceIndex = Math.max(
    0,
    sources.findIndex((s) => s === item.src),
  );
  const openIndex = item.src ? sourceIndex : index;

  return (
    <button
      type="button"
      aria-label={isVideo ? "播放影片" : `查看相片 ${index + 1}`}
      onClick={() => onOpen(sources, openIndex >= 0 ? openIndex : index)}
      className={`relative aspect-square overflow-hidden rounded-[6px] bg-[#e6e9ee] active:opacity-90 ${className}`}
    >
      {isVideo && item.src ? (
        <VideoThumbnail src={item.src} duration={item.duration} />
      ) : item.src ? (
        <img src={item.src} alt="" className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-[12px] text-[#797979]">相片</span>
      )}
    </button>
  );
}
