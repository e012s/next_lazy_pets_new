"use client";

import { useState } from "react";

/**
 * 服務圖標（v1.12 service_icon）：只用 API URL，沒有或載入失敗時留空（保留 className 的大小，版面不變）。
 * @param {{ src?: string | null; className?: string }} props
 */
export function ServiceIcon({ src, className }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const remote = typeof src === "string" && src.trim() && failedSrc !== src ? src.trim() : "";
  if (!remote) {
    return <span aria-hidden className={`inline-block ${
      className ?? ""
    }`} />;
  }
  return (
    <img
      src={remote}
      alt=""
      aria-hidden
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
}
