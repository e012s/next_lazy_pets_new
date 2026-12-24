"use client";

import { UploadVideoPreview } from "@/components/orders/dailyLogMedia";

/**
 * 提交報告前預覽：相片／影片 grid + 留言唯讀 + 可選完成訂單提示。
 */
export function ReportSubmitPreview({
  photoSectionTitle,
  messageLabel,
  photos,
  message,
  confirmNote,
  submitError,
  confirmLabel = "確認提交",
  submitting = false,
  onBack,
  onConfirm,
  onOpenMedia,
}) {
  return (
    <div className="space-y-[22px] px-[15px] pb-6 pt-[18px]">
      <div>
        <h2 className="text-[16px] font-bold text-[#4d5257]">預覽並確認</h2>
        <p className="mt-1 text-[12px] text-[#797979]">請確認以下內容會發送俾客人</p>
      </div>

      {photos.length ? (
      <section>
        <h3 className="text-[14px] font-bold text-[#4d5257]">{photoSectionTitle}</h3>
        <div className="mt-[10px] grid grid-cols-4 gap-[8px]">
          {photos.map((photo) => (
            <button
              key={photo.key}
              type="button"
              onClick={() => onOpenMedia(photo.key)}
              className="relative aspect-square overflow-hidden rounded-[6px] bg-[#e9ecef] p-0 active:opacity-90"
              aria-label={photo.isVideo ? "播放影片" : "查看相片"}
            >
              {photo.isVideo ? (
                <UploadVideoPreview src={photo.src} />
              ) : (
                <img src={photo.src} alt="" className="size-full object-cover" />
              )}
            </button>
          ))}
        </div>
      </section>
      ) : null}

      <section>
        <h3 className="text-[14px] font-bold text-[#4d5257]">{messageLabel}</h3>
        <p className="mt-[10px] whitespace-pre-wrap rounded-[8px] border border-[#c6ccd2] bg-[#f8f9fa] px-[15px] py-[12px] text-[14px] leading-[22px] text-[#4d5257]">
          {message}
        </p>
      </section>

      {confirmNote ? (
        <section className="rounded-[8px] border border-[#f0d4a8] bg-[#fff8ee] px-[15px] py-[12px]">
          {confirmNote.title ? (
            <p className="text-[14px] font-bold text-[#4d5257]">{confirmNote.title}</p>
          ) : null}
          {confirmNote.description ? (
            <p className={`text-[13px] leading-5 text-[#797979]${confirmNote.title ? " mt-1" : ""}`}>
              {confirmNote.description}
            </p>
          ) : null}
        </section>
      ) : null}

      {submitError ? (
        <p role="alert" className="text-[13px] text-[#d95959]">
          {submitError}
        </p>
      ) : null}

      <div className="space-y-3 pt-1">
        <button
          type="button"
          disabled={submitting}
          aria-busy={submitting}
          onClick={onConfirm}
          className="inline-flex h-[48px] w-full items-center justify-center rounded-[8px] bg-[#0091b2] text-[15px] font-bold text-white active:opacity-90 disabled:opacity-60"
        >
          {submitting ? "提交中…" : confirmLabel}
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={onBack}
          className="inline-flex h-[44px] w-full items-center justify-center rounded-[8px] border border-[#c6ccd2] bg-white text-[15px] font-bold text-[#4d5257] active:bg-[#f2f4f6] disabled:opacity-60"
        >
          返回修改
        </button>
      </div>
    </div>
  );
}