"use client";

import { useEffect, useRef, useState } from "react";
import { useLockBodyScroll } from "@/hooks/useLockBodyScroll";
import { retrieveThirdPartyWallet } from "@/service/wallet/walletApi";
import { applyWalletNumbers } from "@/hooks/useWallet";
import { dropinPaymentLabel, loadBraintreeDropin } from "@/lib/braintreeDropin";
import { WalletError, WalletLoading } from "./WalletStatus";

/** One client-token request per open, shared across React Strict Mode's double effect. */
let tokenInflight = null;
function fetchClientToken() {
  if (!tokenInflight) {
    tokenInflight = retrieveThirdPartyWallet({ perPage: 1, withClientToken: true });
    tokenInflight.finally(() => {
      setTimeout(() => {
        tokenInflight = null;
      }, 0);
    });
  }
  return tokenInflight;
}

/**
 * @param {{ onClose: () => void; onAdded: (method: { id: string; label: string; detail: string; icon: string }) => void }} props
 */
export function AddCreditCardSheet({ onClose, onAdded }) {
  const containerRef = useRef(null);
  const dropinRef = useRef(null);
  const [setup, setSetup] = useState({ status: "loading", error: "" });
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useLockBodyScroll(true);

  /* Card fields are Braintree Drop-in (hosted iframes) — card data never touches our app. */
  useEffect(() => {
    let cancelled = false;
    let instance = null;
    (async () => {
      const res = await fetchClientToken();
      if (cancelled) return;
      if (!res.ok || !res.data.clientToken) {
        setSetup({ status: "error", error: res.message || "未能載入付款服務，請稍後再試。" });
        return;
      }
      applyWalletNumbers(res.data);
      try {
        const dropin = await loadBraintreeDropin();
        if (cancelled || !containerRef.current) return;
        containerRef.current.innerHTML = "";
        instance = await dropin.create({
          authorization: res.data.clientToken,
          container: containerRef.current,
          locale: "zh_HK",
          card: { cardholderName: { required: true } },
        });
        if (cancelled) {
          instance.teardown().catch(() => {});
          return;
        }
        dropinRef.current = instance;
        setSetup({ status: "ready", error: "" });
      } catch {
        if (!cancelled) setSetup({ status: "error", error: "未能載入付款服務，請稍後再試。" });
      }
    })();
    return () => {
      cancelled = true;
      dropinRef.current = null;
      if (instance) instance.teardown().catch(() => {});
    };
  }, [attempt]);

  async function submit(event) {
    event.preventDefault();
    const instance = dropinRef.current;
    if (!instance || saving) return;
    setSaving(true);
    try {
      const payload = await instance.requestPaymentMethod();
      onAdded({
        id: `card-${payload.nonce}`,
        label: "信用卡",
        detail: dropinPaymentLabel(payload),
        icon: "/icons/payment-method/credit-card.svg",
        nonce: payload.nonce,
      });
    } catch {
      setError("請輸入有效的信用卡資料。");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-center">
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
        <p className="mt-1 text-[13px] text-[#797979]">資料只會用於本次增值付款。</p>

        <form className="mt-5 space-y-4" onSubmit={submit} autoComplete="off" noValidate>
          {setup.status === "loading" ? <WalletLoading className=" py-6" /> : null}
          {setup.status === "error" ? (
            <WalletError
              message={setup.error}
              onRetry={() => {
                setSetup({ status: "loading", error: "" });
                setAttempt((n) => n + 1);
              }}
              className=" px-0 py-6"
            />
          ) : null}
          <div ref={containerRef} className={setup.status === "ready" ? "" : "hidden"} />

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
              disabled={setup.status !== "ready" || saving}
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand px-4 text-title font-medium text-white transition active:bg-brand-active disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              儲存
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
