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
import ConfirmDialog from "@/components/ConfirmDialog";
import { FullPageLoading } from "@/components/Loading";
import { third_party_update_payment_method } from "@/actions/Authenticate";
import appConfig from "../../../appconfig.json";

/* appconfig.enableCardManagement：刪除／設為預設信用卡，待顧客確認，預設關閉 */
const enableCardManagement = appConfig.enableCardManagement === true;


const isDefaultCard = (card) => Number(card.card_status) === 1;
/** 預設卡排前（同 API） */
const sortCards = (cards) => [...cards].sort((a, b) => Number(isDefaultCard(b)) - Number(isDefaultCard(a)));

export default function WalletPay({ amount = 300, bonus = 0 }) {
  const { data } = useWallet();
  /* 本次新增但未能保存的一次性 nonce 信用卡 */
  const [sessionMethods, setSessionMethods] = useState([]);
  const [method, setMethod] = useState("");
  /* v1.12 已保存的信用卡：retrieve_third_party_wallet 的 cards[]（預設卡排前） */
  const [savedCards, setSavedCards] = useState([]);
  const [deleteCardId, setDeleteCardId] = useState(null);
  const [cardBusy, setCardBusy] = useState(false);
  const [cardError, setCardError] = useState("");
  const savedMethods = savedCards.map((card) => ({
    id: "saved-" + card.id,
    cardId: card.id,
    isDefault: isDefaultCard(card),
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


  const promoRaw = useSyncExternalStore(() => () => { }, () => {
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
  } catch { }
  const payAmount = promo ? promo.payAmount : amount;
  const freeByPromo = Boolean(promo) && payAmount <= 0;
  const cardsLoading = !freeByPromo && payReady === null;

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
    let res;
    try {
      res = await thirdPartyWalletTopUp({
        amount,
        paymentMethodNonce: freeByPromo || picked?.cardId ? undefined : picked?.nonce,
        braintreePaymentId: freeByPromo ? undefined : picked?.cardId,
        promoCode: promo?.code,
      });
    } catch {
      res = { ok: false, message: "增值失敗，請稍後再試。" };
    } finally {
      if (!res?.ok) {
        lockRef.current = false;
        setSubmitting(false);
      }
    }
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
    } catch { }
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

  async function updateCard(cardId, deleteCard) {
    if (!enableCardManagement || cardBusy) return;
    setCardBusy(true);
    setCardError("");
    try {
      const res = await third_party_update_payment_method(
        deleteCard ? { card_id: cardId, is_delete_card: 1 } : { card_id: cardId, card_status: 1 },
      );
      if (res?.status === true) {
        setSavedCards(sortCards(Array.isArray(res.data?.cards) ? res.data.cards : []));
        if (deleteCard && selectedMethod === "saved-" + cardId) setMethod("");
      } else {
        setCardError(res?.message || "更新失敗");
      }
    } catch {
      setCardError("更新失敗");
    } finally {
      setCardBusy(false);
      setDeleteCardId(null);
    }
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
      {submitting ? <FullPageLoading label="提交中…" /> : null}
      {cardBusy && deleteCardId == null ? <FullPageLoading label="處理中…" /> : null}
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
            {cardsLoading ? (
              <div
                className="mt-3 flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#e6e9ee] bg-white px-4 py-12"
                aria-busy="true"
                aria-live="polite"
              >
                <div
                  className="size-8 animate-spin rounded-full border-2 border-[#e8ecef] border-t-brand"
                  role="status"
                  aria-label="載入中"
                />
                <p className="text-[14px] leading-5 text-[#797979]">正在載入付款方式</p>
              </div>
            ) : (
              <>
            <fieldset className="mt-3 space-y-3">
              <legend className="sr-only">付款方式</legend>
              {methods.map((item) => {
                const selected = selectedMethod === item.id;
                const saved = item.cardId != null;
                const select = () => {
                  setMethod(item.id);
                  setError("");
                };
                const radio = (
                  <span
                    className={"inline-flex size-5 shrink-0 items-center justify-center rounded-full border" + (selected
                      ? " border-brand bg-brand text-white"
                      : " border-[#cfd5dc] bg-white")}
                    aria-hidden
                  >
                    {selected ? (
                      <i className="f7-icons size-3 font-bold text-white" aria-hidden>checkmark</i>
                    ) : null}
                  </span>
                );
                const info = (
                  <>
                    <img
                      src={item.icon}
                      alt=""
                      aria-hidden
                      className="size-10 shrink-0 object-contain"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium text-[#4d5257]">
                        {item.label}
                        {enableCardManagement && item.isDefault ? (
                          <span className="ml-2 inline-flex rounded-full bg-brand-soft px-2 py-0.5 align-middle text-[11px] font-medium text-brand">
                            預設
                          </span>
                        ) : null}
                      </span>
                      {item.detail ? (
                        <span className="mt-0.5 block text-[13px] text-[#797979]">
                          {item.detail}
                        </span>
                      ) : null}
                    </span>
                  </>
                );
                const cardClass = "rounded-2xl border bg-white transition" + (selected
                  ? " border-2 border-brand"
                  : " border-[#e6e9ee]");
                if (!saved || !enableCardManagement) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={select}
                      className={"flex w-full items-center gap-3 px-4 py-3.5 text-left " + cardClass + (selected ? " px-[15px] py-[13px]" : "")}
                    >
                      {info}
                      {radio}
                    </button>
                  );
                }
                return (
                  <div key={item.id} className={cardClass}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={select}
                      className={"flex w-full items-center gap-3 px-4 pb-2 pt-3.5 text-left" + (selected ? " px-[15px] pt-[13px]" : "")}
                    >
                      {info}
                      {radio}
                    </button>
                    <div className="flex items-center justify-end gap-4 border-t border-[#eef0f3] px-4 py-2 text-[13px] font-medium">
                      {item.isDefault ? null : (
                        <button
                          type="button"
                          disabled={cardBusy}
                          onClick={() => updateCard(item.cardId, false)}
                          className="text-brand disabled:opacity-50"
                        >
                          設為預設
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={cardBusy}
                        onClick={() => setDeleteCardId(item.cardId)}
                        className="text-[#d95959] disabled:opacity-50"
                      >
                        刪除
                      </button>
                    </div>
                  </div>
                );
              })}
            </fieldset>

            {!freeByPromo ? (
              <button
                type="button"
                className="mt-4 inline-flex items-center gap-1.5 text-[15px] font-medium text-brand"
                onClick={() => setAddCardOpen(true)}
              >
                <img src={iconSrc["plus"]} alt="" aria-hidden className="inline-block object-contain size-4 text-brand" />
                新增信用卡
              </button>
            ) : null}

              </>
            )}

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
                <button
                  type="button"
                  className="font-medium text-brand"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    try {
                      sessionStorage.setItem("legal_from_app", "1");
                    } catch { }
                    navigate("/wallet-terms");
                  }}
                >
                  儲值金條款
                </button>
              </span>
            </label>

            {cardError ? (
              <p role="alert" className="mt-3 text-sm text-[#d95959]">
                {cardError}
              </p>
            ) : null}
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
      <ConfirmDialog
        open={enableCardManagement && deleteCardId != null}
        title="確定刪除這張信用卡？"
        description="刪除後將無法再用這張卡付款。"
        confirmLabel="確定刪除"
        busy={cardBusy}
        onCancel={() => setDeleteCardId(null)}
        onConfirm={() => updateCard(deleteCardId, true)}
      />
      {addCardOpen ? (
        <AddCreditCardSheet
          onClose={() => setAddCardOpen(false)}
          onAdded={handleCardAdded}
        />
      ) : null}
    </div>
  );
}
