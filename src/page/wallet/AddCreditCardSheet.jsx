"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FullPageLoading } from "@/components/Loading";
import { useLockBodyScroll } from "@/hooks/useUi";
import { retrieveThirdPartyWallet } from "@/hooks/useWallet";
import { third_party_create_payment_method } from "@/actions/Authenticate";

const inputClass =
  "h-11 w-full rounded-xl border border-line bg-white px-3 text-field font-normal text-foreground outline-none placeholder:text-placeholder focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/15";
const focusClass = ["border-brand", "ring-2", "ring-brand/15"];
const fieldDomId = {
  number: "wallet-add-card-number",
  expirationDate: "wallet-add-card-expiry",
  cvv: "wallet-add-card-cvc",
  cardholderName: "wallet-add-card-name",
};

/* Hosted Fields 內的 iframe 文字樣式，對齊原本 input（16px、#4d5257、placeholder #b9b9b9） */
const hostedStyles = {
  input: {
    "font-size": "16px",
    "font-weight": "400",
    color: "#4d5257",
    "font-family": '"Noto Sans TC", "PingFang TC", sans-serif',
  },
  ":focus": { color: "#4d5257" },
  ".invalid": { color: "#d95959" },
  "::placeholder": { color: "#b9b9b9" },
};

function cardDetail(details) {
  const last4 = details?.lastFour;
  if (!last4) return "信用卡";
  return (details.cardType || "信用卡") + " •••• " + last4;
}

function hostedErrorMessage(error) {
  const keys = Object.keys(error?.details?.invalidFieldKeys ?? {});
  if (keys.includes("number")) return "請輸入有效的信用卡號碼。";
  if (keys.includes("expirationDate")) return "請輸入有效的到期日（MM/YY），且不可早於本月。";
  if (keys.includes("cvv")) return "請輸入有效的安全碼（CVC）。";
  if (keys.includes("cardholderName")) return "請輸入持卡人姓名。";
  return error?.message || "信用卡資料有誤，請重新輸入。";
}

/**
 * 新增信用卡：卡號／到期日／安全碼／持卡人由 Braintree Hosted Fields 輸入，按「儲存」取得 nonce，
 * 再用 third_party_create_payment_method 保存（v1.12）。保存失敗時在彈窗顯示錯誤，可重試。
 * @param {{ onClose: () => void; onAdded: (method: { id: string; label: string; detail: string; icon: string; nonce?: string; cardId?: number }) => void }} props
 */
export function AddCreditCardSheet({ onClose, onAdded }) {
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const hostedRef = useRef(null);

  useLockBodyScroll(true);

  useEffect(() => {
    let cancelled = false;
    let instance = null;
    (async () => {
      try {
        const wallet = await retrieveThirdPartyWallet({ withClientToken: true });
        const clientToken = wallet.ok ? wallet.data.clientToken : null;
        if (!clientToken) throw new Error(wallet.ok ? "無法取得付款設定，請稍後再試。" : wallet.message);
        const [{ default: client }, { default: hostedFields }] = await Promise.all([
          import("braintree-web/client"),
          import("braintree-web/hosted-fields"),
        ]);
        const clientInstance = await client.create({ authorization: clientToken });
        instance = await hostedFields.create({
          client: clientInstance,
          styles: hostedStyles,
          fields: {
            number: { container: "#wallet-add-card-number", placeholder: "1234 5678 9012 3456" },
            expirationDate: { container: "#wallet-add-card-expiry", placeholder: "MM/YY" },
            cvv: { container: "#wallet-add-card-cvc", placeholder: "CVC" },
            cardholderName: { container: "#wallet-add-card-name", placeholder: "與信用卡相同" },
          },
        });
        if (cancelled) {
          instance.teardown().catch(() => {});
          return;
        }
        instance.on("focus", (event) => {
          document.getElementById(fieldDomId[event.emittedBy])?.classList.add(...focusClass);
        });
        instance.on("blur", (event) => {
          document.getElementById(fieldDomId[event.emittedBy])?.classList.remove(...focusClass);
        });
        hostedRef.current = instance;
        setReady(true);
      } catch (err) {
        if (!cancelled) setError(err?.message || "無法載入付款設定，請稍後再試。");
      }
    })();
    return () => {
      cancelled = true;
      hostedRef.current = null;
      if (instance) instance.teardown().catch(() => {});
    };
  }, []);

  async function submit(event) {
    event.preventDefault();
    const hosted = hostedRef.current;
    if (!hosted || saving) return;
    setSaving(true);
    setError("");
    try {
      const payload = await hosted.tokenize();
      /* card_status 不傳：後端預設備用，第一張卡自動設為預設 */
      const saved = await third_party_create_payment_method({ nonce: payload.nonce });
      if (saved?.status === true && saved.data?.card?.id != null) {
        const card = saved.data.card;
        onAdded({
          id: "saved-" + card.id,
          cardId: card.id,
          label: "信用卡",
          detail: cardDetail({ lastFour: card.last_4, cardType: card.card_type }) || cardDetail(payload.details),
          icon: "/icons/payment-method/credit-card.svg",
        });
        return;
      }
      /* 保存失敗：顯示 API 訊息，不把卡交給付款頁；彈窗保持開啟，可再按「儲存」重試（重新 tokenize） */
      setError(saved?.message || "新增信用卡失敗");
      setSaving(false);
    } catch (err) {
      setError(hostedErrorMessage(err));
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-center">
      {saving ? createPortal(<FullPageLoading label="提交中…" />, document.body) : null}
      <button
        type="button"
        className="absolute inset-0 bg-[#102028]/40"
        aria-label="關閉"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-card-title"
        className="absolute bottom-0 left-1/2 w-full max-w-[500px] -translate-x-1/2 rounded-t-2xl bg-white px-5 pb-8 pt-4 shadow-[0_-8px_32px_rgba(16,40,48,0.12)]"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#e6e9ee]" aria-hidden />
        <h2 id="add-card-title" className="text-[17px] font-medium text-[#4d5257]">
          新增信用卡
        </h2>
        <p className="mt-1 text-[13px] text-[#797979]">儲存後可用於之後的增值付款。</p>

        <form className="mt-5 space-y-4" onSubmit={submit} autoComplete="off" noValidate>
          {/* 載入中：欄位容器保留在 DOM（Hosted Fields 需要），只是隱藏，上面蓋轉圈 */}
          <div className="relative">
          <div className={ready ? "space-y-4" : "space-y-4 invisible"} aria-hidden={!ready}>
          <div>
            <label className="text-sm text-[#797979]" htmlFor="wallet-add-card-number">
              卡號
            </label>
            <div id="wallet-add-card-number" className={inputClass + " mt-1.5 tracking-wide"} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm text-[#797979]" htmlFor="wallet-add-card-expiry">
                到期日
              </label>
              <div id="wallet-add-card-expiry" className={inputClass + " mt-1.5"} />
            </div>
            <div>
              <label className="text-sm text-[#797979]" htmlFor="wallet-add-card-cvc">
                安全碼
              </label>
              <div id="wallet-add-card-cvc" className={inputClass + " mt-1.5"} />
            </div>
          </div>
          <div>
            <label className="text-sm text-[#797979]" htmlFor="wallet-add-card-name">
              持卡人姓名
            </label>
            <div id="wallet-add-card-name" className={inputClass + " mt-1.5"} />
          </div>
          </div>
          {!ready && !error ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="size-6 animate-spin rounded-full border-2 border-[#d9d9d9] border-t-transparent" aria-label="loading" />
            </div>
          ) : null}
          </div>

          {error ? (
            <p role="alert" className="text-sm text-[#d95959]">
              {error}
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-brand bg-white px-4 text-title font-medium text-brand transition active:bg-brand-outline-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={!ready || saving}
              aria-busy={saving}
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand px-4 text-title font-medium text-white transition active:bg-brand-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50"
            >
              儲存
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
