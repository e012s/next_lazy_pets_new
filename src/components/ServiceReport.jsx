"use client";
import { useState } from "react";
import { navigate } from "@/library/navigation";
import { iconSrc } from "@/icons/sources";
import { usePhotoBrowser } from "@/components/PhotoBrowser/PhotoBrowserProvider";
import { FullPageLoading } from "@/components/Loading";
import { ReportSubmitPreview } from "@/components/orders/ReportSubmitPreview";
import { UploadVideoPreview, videoRe } from "@/components/orders/dailyLogMedia";

const MAX_PHOTOS = 4;
const MIN_PHOTOS = 3;
const MAX_CHARS = 300;
const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
const MAX_VIDEOS = 3;
const MEDIA_ACCEPT_IMAGES = "image/*,.jpg,.jpeg,.png,.gif,.webp,.heic,.heif";
const MEDIA_ACCEPT_VIDEOS =
  "video/*,video/quicktime,.mov,.mp4,.m4v,.webm,.3gp";
const VIDEO_EXT = /\.(mov|mp4|webm|m4v|3gp|qt)(\?.*)?$/i;
const IMAGE_EXT = /\.(jpe?g|png|gif|webp|heic|heif|bmp)(\?.*)?$/i;

function isVideoFile(file) {
  if (file.type?.startsWith("video/")) return true;
  return VIDEO_EXT.test(file.name ?? "");
}

function isImageFile(file) {
  if (file.type?.startsWith("image/")) return true;
  return IMAGE_EXT.test(file.name ?? "");
}

function isAllowedMedia(file, allowVideo) {
  if (isImageFile(file)) return true;
  return allowVideo && isVideoFile(file);
}

/** 寄宿「今日日誌」固定文案；`dailyLog` 時套用，呼叫端只傳訂單資料與 pending 狀態。 */
const DAILY_LOG_PRESETS = {
  photoSectionTitle: "上載相片／影片",
  photoRangeLabel: "（1–4 個，必填）",
  photoHint: "客人即時見到 · 影片最大 15MB",
  photoLabels: ["相片", "相片", "相片", "相片"],
  minPhotos: 1,
  placeholderPhotos: true,
  allowVideo: true,
  messageLabel: "給客人留言",
  messagePlaceholder: "例如：今日食晒早晚餐，行咗兩次 30 分鐘。",
  statusSubtitle: "請於今晚 22:00 前最少更新 1 次",
  ctaLabel: "發送今日日誌",
  confirm: {
    title: "確定發送今日日誌？",
    description: "日誌會即時發送給客人。",
    confirmLabel: "確定發送",
  },
  footerHint: "客人即時收到\n退房後訂單先完成，入下月 7 號結算",
  successTitle: "日誌已發送",
  backHref: "/orders",
};

/** 提交報告頁預設；日誌用 `DAILY_LOG_PRESETS`；訂單資料由 `petReportFields` / `repairReportFields` 等 spread 覆寫。 */
const REPORT_DEFAULTS = {
  variant: "pet",
  photoLabels: [],
  defaultMessage: "",
  readOnly: false,
  initialPhotos: 0,
  minPhotos: MIN_PHOTOS,
  photoRangeLabel: "（3–4 張，必填）",
  allowVideo: false,
  statusTone: "started",
  placeholderPhotos: false,
  supplement: false,
};

export function resolveServiceReportProps({ dailyLog = false, ...overrides }) {
  return {
    dailyLog,
    ...REPORT_DEFAULTS,
    ...(dailyLog ? DAILY_LOG_PRESETS : null),
    ...overrides,
  };
}

const SAMPLE_PHOTO = "/images/sample-image.jpg"; // mock image until real upload exists
let photoSeq = 0;
const newPhoto = (src = SAMPLE_PHOTO, uploaded = false, isVideo = false, file = null) => ({
  key: `p${++photoSeq}`,
  src,
  uploaded,
  isVideo,
  file,
});

/** Shared 提交報告 UI；文案大多由 `petReportFields` 或 `dailyLog` 預設帶入。 */
export default function ServiceReport(props) {
  const c = resolveServiceReportProps(props);
  const [photoList, setPhotoList] = useState(() =>
    c.initialPhotoUrls?.length
      ? c.initialPhotoUrls.map((src) => newPhoto(src, true, videoRe.test(String(src))))
      : Array.from(
          { length: c.readOnly ? Math.max(c.initialPhotos, c.minPhotos) : c.initialPhotos },
          () => newPhoto(),
        ),
  );
  const photos = photoList.length;
  const [message, setMessage] = useState(c.defaultMessage);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const { open: openPhotoBrowser } = usePhotoBrowser();

  function isViewablePhoto(photo) {
    if (c.placeholderPhotos && !photo.uploaded) return false;
    if (!photo.src || photo.src === SAMPLE_PHOTO) return false;
    return true;
  }

  function viewableMedia() {
    return photoList
      .filter(isViewablePhoto)
      .map((p) => ({ src: p.src, isVideo: p.isVideo }));
  }

  function openMedia(key) {
    const photo = photoList.find((p) => p.key === key);
    if (!photo || !isViewablePhoto(photo)) return;
    const list = viewableMedia();
    const index = list.findIndex((m) => m.src === photo.src);
    if (index < 0) return;
    openPhotoBrowser(list, index);
  }

  function addPhotos(event) {
    const picked = Array.from(event.target.files ?? []).filter((f) => isAllowedMedia(f, c.allowVideo));
    event.target.value = ""; // allow picking the same file again
    if (c.readOnly || picked.length === 0) return;
    const oversized = picked.filter((f) => isVideoFile(f) && f.size > MAX_VIDEO_BYTES);
    const files = picked.filter((f) => !(isVideoFile(f) && f.size > MAX_VIDEO_BYTES));
    if (oversized.length) {
      setError("影片大小不能超過 15MB。");
      if (files.length === 0) return;
    } else {
      setError("");
    }
    setPhotoList((list) => {
      const room = MAX_PHOTOS - list.length;
      if (room <= 0) return list;
      let videoCount = list.filter((p) => p.isVideo).length;
      let skippedVideoCap = false;
      const next = [];
      for (const f of files) {
        if (next.length >= room) break;
        if (isVideoFile(f)) {
          if (videoCount >= MAX_VIDEOS) {
            skippedVideoCap = true;
            continue;
          }
          videoCount += 1;
        }
        next.push(f);
      }
      if (skippedVideoCap) {
        setError(`最多上載 ${MAX_VIDEOS} 段影片。`);
        if (next.length === 0) return list;
      }
      return [...list, ...next.map((f) => newPhoto(URL.createObjectURL(f), true, isVideoFile(f), f))];
    });
  }

  function removePhoto(key) {
    if (c.readOnly || sent) return;
    setPhotoList((list) => {
      const target = list.find((p) => p.key === key);
      if (target?.uploaded) URL.revokeObjectURL(target.src);
      return list.filter((p) => p.key !== key);
    });
  }

  const [submitting, setSubmitting] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewError, setPreviewError] = useState("");

  function validateBeforePreview() {
    if (c.supplement) {
      /* 補充說明只填留言，不上載相片／影片 */
      if (!message.trim()) {
        setError("請輸入補充說明");
        return false;
      }
      setError("");
      return true;
    }
    if (photos < c.minPhotos) {
      setError(
        c.allowVideo ? `請上載最少 ${c.minPhotos} 個相片／影片。` : `請上載最少 ${c.minPhotos} 張相片。`,
      );
      return false;
    }
    if (!message.trim()) {
      setError(`請填寫${c.messageLabel}。`);
      return false;
    }
    const ready = photoList.filter(isViewablePhoto);
    if (ready.length < c.minPhotos) {
      setError(
        c.allowVideo ? `請上載最少 ${c.minPhotos} 個相片／影片。` : `請上載最少 ${c.minPhotos} 張相片。`,
      );
      return false;
    }
    setError("");
    return true;
  }

  function openPreview() {
    if (submitting) return;
    if (c.readOnly) {
      navigate(c.backHref);
      return;
    }
    if (!validateBeforePreview()) return;
    setPreviewError("");
    setShowPreview(true);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function executeSubmit() {
    if (submitting) return;
    setPreviewError("");
    if (c.onSubmit) {
      setSubmitting(true);
      const uploads = photoList.filter((p) => p.file);
      let res;
      try {
        res = await c.onSubmit({
          message: message.trim(),
          photos: uploads.filter((p) => !p.isVideo).map((p) => p.file),
          videos: uploads.filter((p) => p.isVideo).map((p) => p.file),
        });
      } catch (err) {
        res = { status: false, message: err?.message };
      } finally {
        setSubmitting(false);
      }
      if (res?.status !== true) {
        const msg = res?.message || "提交失敗，請再試。";
        setPreviewError(msg);
        setError(msg);
        return;
      }
    }
    setShowPreview(false);
    setSent(true);
  }

  if (sent) {
    return (
      <div className="flex min-h-[calc(100dvh-52px)] flex-col items-center justify-center px-[30px] text-center">
        <span className="flex size-[64px] items-center justify-center rounded-full bg-[#0091b2]">
          <img src="/icons/check.svg" alt="" aria-hidden className="size-7 brightness-0 invert" />
        </span>
        <h2 className="mt-4 text-[18px] font-bold text-[#4d5257]">{c.successTitle ?? "報告已提交"}</h2>
        <p className="mt-2 text-[13px] leading-5 text-[#797979]">
          {c.successBody ??
            (c.dailyLog ? (
              <>
                相片同留言已發送俾客人。
                <br />
                退房後訂單先完成，酬勞入下月 7 號結算。
              </>
            ) : (
              <>
                相片同{c.variant === "repair" ? "說明" : "留言"}已發送俾客人，訂單已完成。
                <br />
                酬勞會入下月 7 號結算。
              </>
            ))}
        </p>
        <button
          type="button"
          onClick={() => navigate(c.backHref)}
          className="mt-8 inline-flex h-[44px] w-full items-center justify-center rounded-[8px] bg-[#0091b2] text-[15px] font-bold text-white active:opacity-90"
        >
          返回訂單
        </button>
      </div>
    );
  }

  const canDelete = !c.readOnly && !sent;

  return (
    <div data-report-id={c.id} data-variant={c.variant}>
      {submitting ? <FullPageLoading label="提交中…" /> : null}
      {/* Teal banner */}
      <section className="bg-[#0091b2] px-[15px] pb-[14px] pt-[16px] text-white">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[15px] font-bold leading-5">{c.bannerWhen}</p>
          <span className="inline-flex h-[24px] shrink-0 items-center gap-1 rounded-full bg-white px-[10px] text-[12px] font-bold text-[#0091b2]">
            {c.variant === "pet" ? (
              <img src="/icons/order-detail/clock_blue.svg" alt="" aria-hidden className="size-[14px]" />
            ) : null}
            {c.statusBadge}
          </span>
        </div>
        <p className="mt-[6px] text-[12px] font-bold leading-[18px] text-white/90">{c.bannerDetail}</p>
      </section>

      {showPreview ? (
        <ReportSubmitPreview
          photoSectionTitle={c.photoSectionTitle}
          messageLabel={c.messageLabel}
          photos={c.supplement ? [] : photoList.filter(isViewablePhoto)}
          message={message.trim()}
          confirmNote={c.confirm}
          submitError={previewError}
          confirmLabel={c.confirm?.confirmLabel ?? "確認提交"}
          submitting={submitting}
          onBack={() => {
            if (!submitting) setShowPreview(false);
          }}
          onConfirm={executeSubmit}
          onOpenMedia={openMedia}
        />
      ) : (
      <div className="space-y-[22px] px-[15px] pb-6 pt-[18px]">
        {/* Status card */}
        <section className="flex items-center gap-3 rounded-[8px] border border-[#c6ccd2] bg-white px-[15px] py-[14px]">
          {c.statusTone === "pending" ? (
            <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-[#d95959] text-[13px] font-bold leading-none text-white" aria-hidden>
              !
            </span>
          ) : (
            <span className="flex size-[28px] shrink-0 items-center justify-center rounded-full bg-[#0091b2]">
              <img src="/icons/check.svg" alt="" aria-hidden className="size-[14px] brightness-0 invert" />
            </span>
          )}
          <div>
            <p className="text-[14px] font-bold text-[#4d5257]">
              {c.statusTitle ?? (c.readOnly ? "已完成服務" : `已開始服務（${c.startedAt}）`)}
            </p>
            <p className="text-[12px] text-[#797979]">{c.statusSubtitle ?? "客人已收到通知"}</p>
          </div>
        </section>

        {/* Photos：補充說明只填留言，不顯示上載區 */}
        {c.supplement ? null : (
        <section>
          <div className="flex items-baseline justify-between">
            <h2 className="text-[14px] font-bold text-[#4d5257]">
              {c.photoSectionTitle}
              <span className="ml-1 text-[12px] font-normal text-[#797979]">{c.photoRangeLabel}</span>
            </h2>
            <span className="text-[12px] text-[#797979]">
              {photos} / {MAX_PHOTOS}
            </span>
          </div>
          {c.photoHint ? <p className="mt-1 text-[12px] text-[#797979]">{c.photoHint}</p> : null}
          <div className="mt-[10px] grid grid-cols-4 gap-[8px]">
            {photoList.map((photo, i) => {
              const label = c.photoLabels[i] ?? "相片";
              const viewable = isViewablePhoto(photo);
              const tileBody =
                c.placeholderPhotos && !photo.uploaded ? (
                  <span
                    role="img"
                    aria-label={label}
                    className="flex size-full items-center justify-center bg-[repeating-linear-gradient(135deg,#e9ecef_0px,#e9ecef_6px,#f5f6f8_6px,#f5f6f8_12px)] text-[12px] leading-normal text-[#797979]"
                  >
                    {label}
                  </span>
                ) : photo.isVideo ? (
                  <UploadVideoPreview src={photo.src} />
                ) : (
                  <img src={photo.src} alt={label} className="size-full object-cover" />
                );
              return (
                <div key={photo.key} className="relative aspect-square overflow-hidden rounded-[6px] bg-[#e9ecef]">
                  {viewable ? (
                    <button
                      type="button"
                      aria-label={photo.isVideo ? "播放影片" : `查看${label}`}
                      onClick={() => openMedia(photo.key)}
                      className="block size-full p-0 text-left active:opacity-90"
                    >
                      {tileBody}
                    </button>
                  ) : (
                    tileBody
                  )}
                  {canDelete ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removePhoto(photo.key);
                      }}
                      aria-label={`刪除${label}`}
                      className="absolute top-1.5 right-1.5 z-10 flex items-center justify-center text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
                    >
                      <img src={iconSrc["close"]} alt="" aria-hidden className="inline-block object-contain size-5" />
                    </button>
                  ) : null}
                </div>
              );
            })}
            {!c.readOnly && photos < MAX_PHOTOS ? (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-[6px] border border-[#c6ccd2] bg-white text-[12px] text-[#4d5257] active:bg-[#f2f4f6] focus-within:outline-2 focus-within:outline-[#0091b2]">
                <input
                  type="file"
                  accept={c.allowVideo ? `${MEDIA_ACCEPT_IMAGES},${MEDIA_ACCEPT_VIDEOS}` : MEDIA_ACCEPT_IMAGES}
                  multiple
                  onChange={addPhotos}
                  className="sr-only"
                />
                <img src="/icons/camera.svg" alt="" aria-hidden className="size-[20px]" />
                影相
              </label>
            ) : null}
          </div>
        </section>
        )}

        {/* Message */}
        <section>
          <label htmlFor={`report-msg-${c.id}`} className="text-[14px] font-bold text-[#4d5257]">
            {c.messageLabel}
            <span className="ml-1 text-[12px] font-normal text-[#797979]">{"（必填）"}</span>
          </label>
          <textarea
            id={`report-msg-${c.id}`}
            value={message}
            readOnly={c.readOnly}
            maxLength={MAX_CHARS}
            rows={4}
            placeholder={c.messagePlaceholder}
            onChange={(e) => {
              setError("");
              setMessage(e.target.value.slice(0, MAX_CHARS));
            }}
            className="mt-[10px] w-full resize-none rounded-[8px] border border-[#c6ccd2] bg-white px-[15px] py-[12px] text-[14px] leading-[22px] text-[#4d5257] outline-none placeholder:text-[#b5bcc3] focus-visible:border-[#0091b2]"
          />
          <p className="mt-1 text-right text-[12px] text-[#797979]">
            {message.length}/{MAX_CHARS}
          </p>
        </section>

        {error ? (
          <p role="alert" className="text-[13px] text-[#d95959]">
            {error}
          </p>
        ) : null}

        {/* CTA */}
        <div>
          <button
            type="button"
            onClick={openPreview}
            disabled={submitting}
            aria-busy={submitting}
            className={`inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[8px] bg-[#0091b2] text-[15px] font-bold text-white active:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0091b2]`}
          >
            {c.readOnly ? null : (
              <img src="/icons/check.svg" alt="" aria-hidden className="size-[16px] brightness-0 invert" />
            )}
            {c.readOnly ? "返回訂單" : (c.ctaLabel ?? "完成服務並提交報告")}
          </button>
          <p className="mt-3 whitespace-pre-line text-center text-[13px] text-[#797979]">{c.footerHint}</p>
        </div>
      </div>
      )}
    </div>
  );
}
