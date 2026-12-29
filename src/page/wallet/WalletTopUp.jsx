"use client";

import { useState } from "react";
import { third_party_wallet_check_promo_code } from "@/actions/Authenticate";
import { topUpCaptions } from "@/services/mock/wallet";
import { topUpCaption, walletMoney, loadWallet, useWallet } from "@/hooks/useWallet";
import { WalletError, WalletLoading } from "./WalletStatus";
import { money } from "@/services/functionService";
import { navigate } from "@/library/navigation";
import { RegisteredData } from "@/components/RegisteredData";

const PREFERRED_AMOUNT = 300;
export default function WalletTopUp() {
  const { data, loading, error } = useWallet();
  /** Amount buttons come from the API (`top_up_options`); captions from the design. */
  const topUpChoices = (data?.topUpOptions ?? []).map((value) => ({
    amount: value,
    caption: topUpCaptions[value] ?? topUpCaption(value),
  }));
  const options = topUpChoices.map((choice) => choice.amount);
  const fallbackAmount = options.includes(PREFERRED_AMOUNT) ? PREFERRED_AMOUNT : options[0] ?? 0;
  const [picked, setAmount] = useState(null);
  const amount = options.includes(picked) ? picked : fallbackAmount;
  const balance = data?.available ?? 0;
  /* 優惠碼：按「使用」用 third_party_wallet_check_promo_code 試算（只顯示結果，不影響付款流程）。 */
  const [code, setCode] = useState("");
  const [promo, setPromo] = useState(null);
  const [checking, setChecking] = useState(false);
  /* 試算當下的優惠碼與金額；改了其中一個，結果就不再顯示 */
  const [promoKey, setPromoKey] = useState("");
  const nextBalance = balance + amount;
  const promoShown = promo && promoKey === code.trim() + "|" + amount ? promo : null;
  async function applyCode() {
    if (checking) return;
    const promoCode = code.trim();
    if (!promoCode) {
      setPromoKey("|" + amount);
      setPromo({ ok: false, message: "請輸入優惠碼" });
      return;
    }
    setChecking(true);
    const key = promoCode + "|" + amount;
    setPromoKey(key);
    let res;
    try {
      res = await third_party_wallet_check_promo_code({ amount, promo_code: promoCode });
    } catch {
      res = null;
    } finally {
      setChecking(false);
    }
    
    setPromo(
      res?.status === true && res.data
        ? { ok: true, data: res.data }
        : { ok: false, message: res?.message || "優惠碼無效" },
    );
  }
  return (<div className="space-y-4 px-5 py-4">
    <RegisteredData afterRegistered="即可增值儲值金。">
      {!data && loading ? <WalletLoading /> : null}
      {!data && !loading && error ? (
        <WalletError message={error} onRetry={() => loadWallet({ force: true })} />
      ) : null}
      {data ? (<>
      <section className="py-2 flex items-center justify-between mb-2">
        <p className="text-[14px] text-[#797979]">目前餘額</p>
        <p className="text[16px] font-bold text-foreground">{walletMoney(balance)}</p>
      </section>

      <p className="text-[14px] font-bold">選擇增值金額</p>
      <div className="grid grid-cols-2 gap-3">
        {topUpChoices.map((choice) => {
          const selected = amount === choice.amount;
          return (<button key={choice.amount} type="button" aria-pressed={selected} onClick={() => setAmount(choice.amount)} className={`rounded-2xl border px-3 py-4 text-center${selected ? " border-[#0091b2] bg-[#0091b2]" : " border-[#e6e9ee] bg-white"}`}>
            <span className={`block text-[22px] font-bold text-foreground${selected ? " text-white" : " text-foreground"}`}>{money(choice.amount)}</span>
            <span className={`mt-1 block text-[14px] text-muted${selected ? " text-white" : " text-foreground"}`}>{choice.caption}</span>
          </button>);
        })}
      </div>
      <section className="rounded-2xl bg-white p-4">
        <p className="text-sm text-[#797979]">優惠碼</p>
        <div className="mt-2 flex gap-2">
          <input className="h-11 w-full rounded-xl border border-line bg-white px-3 text-field font-normal text-foreground outline-none placeholder:text-placeholder focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/15" value={code} onChange={(event) => setCode(event.target.value)} aria-label="優惠碼" />
          <button type="button" onClick={applyCode} disabled={checking} aria-busy={checking} className="h-11 shrink-0 rounded-xl bg-[#0091b2] px-4 text-sm font-medium text-white disabled:opacity-60">
            {checking ? "處理中…" : "使用"}
          </button>
        </div>
        {promoShown && !promo.ok ? (
          <p role="alert" className="mt-2 text-[14px] leading-5 text-[#c0392b]">{promo.message}</p>
        ) : null}
        {promoShown?.ok ? (
          <div className="mt-3 space-y-2 text-[13px] leading-5 text-[#4d5257]">
            <div className="flex justify-between"><span>增值金額</span><span>{money(Number(promo.data.amount) || 0)}</span></div>
            <div className="flex justify-between"><span>優惠折扣</span><span>-{money(Number(promo.data.discount_amount) || 0)}</span></div>
            <div className="flex justify-between font-bold"><span>實付金額</span><span className="text-[#0091b2]">{money(Number(promo.data.pay_amount) || 0)}</span></div>
          </div>
        ) : null}
      </section>
      <section className="rounded-2xl bg-white p-4 text-sm">
        <div className="flex justify-between text-[#4d5257]">
          <span>增值金額</span>
          <span>{money(amount)}</span>
        </div>
        <div className="my-3 h-px bg-[#eef1f4]" />
        <div className="flex items-end justify-between">
          <span>增值後餘額</span>
          <span className="text-xl font-bold text-[#0091b2]">{walletMoney(nextBalance)}</span>
        </div>
      </section>
      <p className="text-[12px] leading-5 text-[#797979]">儲值金只可用作報價費，不設退款或提款。</p>
      <button
        type="button"
        onClick={() => {
          /* 已試算成功的優惠碼帶到付款頁 */
          try {
            if (promoShown?.ok) {
              sessionStorage.setItem("walletPromo", JSON.stringify({ amount, code: promoShown.data.promo_code || code.trim(), payAmount: Number(promoShown.data.pay_amount) }));
            } else {
              sessionStorage.removeItem("walletPromo");
            }
          } catch {}
          navigate(`/balance/pay?amount=${amount}`);
        }}
        className="inline-flex h-11 w-full items-center justify-center gap-1 rounded-xl bg-brand px-4 text-title font-medium text-white transition active:bg-brand-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        下一步
      </button>
      </>) : null}
    </RegisteredData>
  </div>);
}
