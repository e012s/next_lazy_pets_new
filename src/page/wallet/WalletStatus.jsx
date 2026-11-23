"use client";

import { LazyLoadingMark } from "@/components/Loading";
import { walletRecordAmount } from "@/service/wallet/walletApi";

export function WalletLoading({ className = " py-10" }) {
  return (
    <div className={`flex justify-center${className}`}>
      <LazyLoadingMark size="sm" />
    </div>
  );
}

export function WalletError({ message, onRetry, className = " px-4 py-8" }) {
  return (
    <div className={`text-center${className}`}>
      <p role="alert" className="text-sm text-[#d95959]">
        {message || "載入儲值金失敗"}
      </p>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="mt-3 text-sm font-medium text-brand">
          重試
        </button>
      ) : null}
    </div>
  );
}

export function WalletEmpty({ text = "暫時未有儲值金紀錄", className = " px-4 py-8" }) {
  return <p className={`text-center text-sm text-[#797979]${className}`}>{text}</p>;
}

const AMOUNT_TONE = {
  hold: "text-[#d95959]",
  credit: "text-[#0091b2]",
  debit: "text-[#4d5257]",
};

/** Shared amount cell for wallet records (/balance, 收入 > 儲值金, 過去紀錄). */
export function WalletRecordAmount({ row }) {
  const { label, tone } = walletRecordAmount(row);
  return <span className={`shrink-0 text-sm font-bold ${AMOUNT_TONE[tone]}`}>{label}</span>;
}
