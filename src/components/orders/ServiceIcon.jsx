"use client";

import { useState } from "react";

/**
 * 服務圖標（v1.12 service_icon）：有 API URL 就用它，沒有或載入失敗時用原本的本地圖標。
 * className 沿用原本 <img> 的 class，大小、形狀不變。
 * @param {{ src?: string | null; fallback: string; className?: string }} props
 */
export function ServiceIcon({ src, fallback, className }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const remote = typeof src === "string" && src.trim() && failedSrc !== src ? src.trim() : "";
  return (
    <img
      src={remote || fallback}
      alt=""
      aria-hidden
      className={className}
      onError={remote ? () => setFailedSrc(src) : undefined}
    />
  );
}
