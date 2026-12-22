"use client";

import { useState } from "react";

export const videoRe = /\.(mov|mp4|webm|m4v|3gp)(\?|$)/i;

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

export function mediaOpenSources(media) {
  return (media ?? [])
    .filter((m) => m?.src)
    .map((m) => ({
      src: m.src,
      isVideo: m.type === "video" || videoRe.test(String(m.src)),
    }));
}

export function UploadVideoPreview({ src, duration }) {
  const provided = durationLabel(duration);
  const [label, setLabel] = useState(provided);
  const [failed, setFailed] = useState(false);

  function readMeta(el) {
    if (!el) return;
    try {
      const t = Number.isFinite(el.duration) && el.duration > 0 ? Math.min(0.05, el.duration * 0.01) : 0.01;
      if (el.currentTime < t) el.currentTime = t;
    } catch {
      /* ignore seek before metadata */
    }
    if (!provided) {
      const text = formatVideoDuration(el.duration);
      if (text) setLabel(text);
    }
  }

  return (
    <div
      className="relative flex size-full flex-col items-center justify-center gap-2 overflow-hidden bg-[#4d5257]"
      aria-label="影片"
    >
      {!failed ? (
        <video
          src={src}
          muted
          playsInline
          preload="metadata"
          aria-hidden
          onLoadedMetadata={(e) => readMeta(e.currentTarget)}
          onLoadedData={(e) => readMeta(e.currentTarget)}
          onDurationChange={(e) => readMeta(e.currentTarget)}
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : null}
      <span className="absolute inset-0 bg-black/45" aria-hidden />
      <span
        className="relative z-[1] block size-0 border-y-[7px] border-l-[12px] border-y-transparent border-l-white"
        style={{ marginLeft: 3 }}
        aria-hidden
      />
      <span className="relative z-[1] text-[13px] font-medium leading-none tabular-nums text-white">
        {label || "…"}
      </span>
    </div>
  );
}

export function VideoThumbnail({ src, duration }) {
  if (!src) return null;
  return (
    <div className="absolute inset-0 size-full overflow-hidden rounded-[inherit]">
      <UploadVideoPreview src={src} duration={duration} />
    </div>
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
