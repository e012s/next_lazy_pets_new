"use client";

import { iconSrc } from "@/icons/sources";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { retrieveThirdPartyWallet } from "@/hooks/useWallet";
import {
  formatReceiptTime,
  thirdPartyWalletTopUp,
  walletMoney,
  applyWalletNumbers,
  loadWallet,
  useWallet,
} from "@/hooks/useWallet";
import { money } from "@/services/functionService";
import { navigate } from "@/library/navigation";
import { RegisteredData, useNeedsRegistration } from "@/components/RegisteredData";
import { AddCreditCardSheet } from "./AddCreditCardSheet";


export default function WalletPay({ amount = 300, bonus = 0 }) {
  const { data } = useWallet();
  /* 本次新增但未能保存的一次性 nonce 信用卡 */
  const [sessionMethods, setSessionMethods] = useState([]);
  const [method, setMethod] = useState("");
  /* v1.12 已保存的信用卡：retrieve_third_party_wallet 的 cards[]（預設卡排前） */
  const [savedCards, setSavedCards] = useState([]);
  const savedMethods = savedCards.map((card) => ({
    id: "saved-" + card.id,
    cardId: card.id,
    label: "信用卡",
    detail: (card.card_type || "信用卡") + " •••• " + (card.last_4 ?? ""),
    icon: "/icons/payment-method/credit-card.svg",
  }));
  const methods = [...savedMethods, ...sessionMethods.filter((item) => !savedMethods.some((s) => s.id === item.id))];
  /* 未手動選擇時，預設選第一張（預設卡） */
  const selectedMethod = method || methods[0]?.id || "";
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [addCardOpen, setAddCardOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const lockRef = useRef(false);
  const [payReady, setPayReady] = useState(null);


  const promoRaw = useSyncExternalStore(() => () => {}, () => {
    try {
      return sessionStorage.getItem("walletPromo") || "";
    } catch {
      return "";
    }
  }, () => "");
  let promo = null;
  try {
    const saved = JSON.parse(promoRaw || "null");
    if (saved?.code && Number(saved.amount) === Number(amount) && Number.isFinite(Number(saved.payAmount))) {
      promo = { code: String(saved.code), payAmount: Number(saved.payAmount) };
    }
  } catch {}
  const payAmount = promo ? promo.payAmount : amount;
  const freeByPromo = Boolean(promo) && payAmount <= 0;

  /* 需要刷卡時先確認能取得 Braintree client token；取不到就停用付款按鈕 */
  useEffect(() => {
    if (freeByPromo) return undefined;
    let cancelled = false;
    retrieveThirdPartyWallet({ withClientToken: true }).then((res) => {
      if (cancelled) return;
      const ok = Boolean(res.ok && res.data.clientToken);
      if (res.ok) setSavedCards(Array.isArray(res.data.cards) ? res.data.cards : []);
      setPayReady(ok);
      if (!ok) setError(res.ok ? "無法取得付款設定，請稍後再試。" : res.message);
    });
    return () => {
      cancelled = true;
    };
  }, [freeByPromo]);

  const nextBalance = (data?.available ?? 0) + amount + bonus;
  const amountValid = !data || data.topUpOptions.includes(amount);
  const needsRegistration = useNeedsRegistration();

  async function confirmPay() {
    if (submitting) return;
    if (!freeByPromo && !methods.some((item) => item.id === selectedMethod)) {
      setError("請選擇付款方式。");
      return;
    }
    if (!agreed) {
      setError("請先同意儲值金條款。");
      return;
    }
    if (!amountValid) {
      setError("增值金額無效，請返回重新選擇。");
      return;
    }
    const picked = methods.find((item) => item.id === selectedMethod);
    if (!freeByPromo && payReady !== true) return;
    if (lockRef.current) return;
    lockRef.current = true;
    setSubmitting(true);
    const res = await thirdPartyWalletTopUp({
      amount,
      paymentMethodNonce: freeByPromo || picked?.cardId ? undefined : picked?.nonce,
      braintreePaymentId: freeByPromo ? undefined : picked?.cardId,
      promoCode: promo?.code,
    });
    if (!res.ok) {
      lockRef.current = false;
      setSubmitting(false);
      /* 「付款方式不存在」等錯誤直接顯示 API 訊息 */
      setError(res.message);
      /* A nonce is single-use: drop the one-time card so the user adds it again. 已保存的卡保留。 */
      if (!freeByPromo && !picked?.cardId) {
        setSessionMethods((current) => current.filter((item) => item.id !== picked.id));
        setMethod("");
      }
      if (!freeByPromo && picked?.cardId) {
        retrieveThirdPartyWallet({ withClientToken: true }).then((r) => {
          if (r.ok) setSavedCards(Array.isArray(r.data.cards) ? r.data.cards : []);
        });
      }
      return;
    }
    try {
      sessionStorage.removeItem("walletPromo");
    } catch {}
    applyWalletNumbers(res.data);
    loadWallet({ force: true });
    const query = new URLSearchParams({
      amount: String(res.data.amount),
      available: String(res.data.available),
      trxno: res.data.trxno,
      pay: picked?.detail || picked?.label || "",
      at: formatReceiptTime(new Date()),
    });
    navigate(`/balance/success?${query.toString()}`, "replace");
  }

  function handleCardAdded(next) {
    if (next.cardId != null) {
      retrieveThirdPartyWallet({ withClientToken: true }).then((r) => {
        if (r.ok) setSavedCards(Array.isArray(r.data.cards) ? r.data.cards : []);
      });
    } else {
      setSessionMethods((current) => [...current, next]);
    }
    setMethod(next.id);
    setAddCardOpen(false);
    setError("");
  }

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col bg-[#f9fafc]">
      <div className="flex-1 px-5 py-4">
        <RegisteredData afterRegistered="即可增值儲值金。">
          <section className="rounded-xl border border-[#c8cbcf] bg-white px-4 py-4 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[15px] font-medium text-[#4d5257]">增值金額</span>
              <span className="shrink-0 text-[28px] font-bold leading-none text-brand">
                {money(amount)}
              </span>
            </div>
            <p className="text-[13px] text-[#797979]">
              增值後餘額 {walletMoney(nextBalance)}
            </p>
          </section>

          <section className="mt-5">
            <h2 className="text-[15px] font-medium text-[#4d5257]">選擇付款方式</h2>
            <fieldset className="mt-3 space-y-3">
              <legend className="sr-only">付款方式</legend>
              {methods.map((item) => {
                const selected = selectedMethod === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setMethod(item.id);
                      setError("");
                    }}
                    className={`flex w-full items-center gap-3 rounded-2xl border bg-white px-4 py-3.5 text-left transition${selected
                        ? " border-2 border-brand px-[15px] py-[13px]"
                        : " border-[#e6e9ee]"}`}
                  >
                    <img
                      src={item.icon}
                      alt=""
                      aria-hidden
                      className="size-10 shrink-0 object-contain"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium text-[#4d5257]">
                        {item.label}
                      </span>
                      {item.detail ? (
                        <span className="mt-0.5 block text-[13px] text-[#797979]">
                          {item.detail}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full border${selected
                          ? " border-brand bg-brand text-white"
                          : " border-[#cfd5dc] bg-white"}`}
                      aria-hidden
                    >
                      {selected ? (
                        <i className="f7-icons size-3 font-bold text-white" aria-hidden>checkmark</i>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </fieldset>

            <button
              type="button"
              className="mt-4 inline-flex items-center gap-1.5 text-[15px] font-medium text-brand"
              onClick={() => setAddCardOpen(true)}
            >
              <img src={iconSrc["plus"]} alt="" aria-hidden className="inline-block object-contain size-4 text-brand" />
              新增信用卡
            </button>

            <label className="mt-5 flex items-start gap-2 text-[14px] text-[#797979]">
              <button
                type="button"
                role="checkbox"
                aria-checked={agreed}
                onClick={() => {
                  setAgreed((v) => !v);
                  setError("");
                }}
                className={`mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border${agreed ? " border-brand bg-brand text-white" : " border-[#cfd5dc] bg-white"}`}
              >
                {agreed ? (
                  <i className="f7-icons size-3 font-bold text-white" aria-hidden>checkmark</i>
                ) : null}
              </button>
              <span>
                我同意{" "}
                <button type="button" className="font-medium text-brand">
                  儲值金條款
                </button>
              </span>
            </label>

            {error ? (
              <p role="alert" className="mt-3 text-sm text-[#d95959]">
                {error}
              </p>
            ) : null}
          </section>
        </RegisteredData>
      </div>

      <footer className="mt-auto bg-[#f9fafc] px-5 pb-5 pt-2">
        {needsRegistration ? null : (
          <button type="button" onClick={confirmPay} disabled={submitting || (!freeByPromo && payReady !== true)} className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-brand text-[16px] font-bold text-white transition active:bg-brand-active disabled:opacity-50">
            確認付款 {money(payAmount)}
          </button>
        )}
      </footer>
      {addCardOpen ? (
        <AddCreditCardSheet
          onClose={() => setAddCardOpen(false)}
          onAdded={handleCardAdded}
        />
      ) : null}
    </div>
  );
}
