"use client";

import { useEffect, useId, useRef } from "react";
import { useLockBodyScroll } from "@/hooks/useUi";
import { FullPageLoading } from "@/components/Loading";

/**
 * 置中確認彈窗，樣式跟 HomeScreen 的 RegisterPromptSheet。
 * 用原生 <dialog> + showModal()，瀏覽器會把它放在最上層（top layer），
 * 所以不會被抽屜、header、底部 tab bar 蓋住。
 * 打開時鎖住背景捲動；busy 時不能關閉，也不能再按確認。
 */
export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "確定",
  cancelLabel = "取消",
  busy = false,
  busyLabel = "處理中…",
  onConfirm,
  onCancel,
}) {
  const id = useId();
  const titleId = `confirm-title-${id}`;
  const descId = `confirm-desc-${id}`;
  const ref = useRef(null);

  useLockBodyScroll(open);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none items-center justify-center bg-transparent px-5 touch-none overscroll-contain open:flex backdrop:bg-[#102028]/40"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerMove={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
      onTouchMove={(event) => event.stopPropagation()}
      onCancel={(event) => {
        // Escape 鍵：交給 React 狀態關閉
        event.preventDefault();
        if (!busy) onCancel?.();
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget && !busy) onCancel?.();
      }}
    >
      <div className="w-full max-w-[22rem] rounded-2xl bg-white p-5 shadow-xl">
        <h2 id={titleId} className="text-lg font-medium">
          {title}
        </h2>
        {description ? (
          <p id={descId} className="mt-2 text-sm leading-5 text-muted">
            {description}
          </p>
        ) : null}
        <button
          type="button"
          disabled={busy}
          aria-busy={busy}
          className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand px-4 text-title font-medium text-white transition active:bg-brand-active disabled:opacity-60"
          onClick={() => {
            if (!busy) onConfirm?.();
          }}
        >
          {busy ? "處理中…" : confirmLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          className="mt-3 inline-flex h-11 w-full items-center justify-center rounded-xl border border-[#dfe3e6] bg-white px-4 text-title font-medium transition active:bg-[#f3f5f7] disabled:opacity-60"
          onClick={() => {
            if (!busy) onCancel?.();
          }}
        >
          {cancelLabel}
        </button>
      </div>
      {open && busy ? <FullPageLoading label={busyLabel} /> : null}
    </dialog>
  );
}

