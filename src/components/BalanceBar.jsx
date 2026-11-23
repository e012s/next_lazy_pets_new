"use client";

import { useWallet } from "@/hooks/useWallet";
import { walletMoney } from "@/service/wallet/walletApi";
import { navigate } from "@/lib/navigation";

const balanceLabelClass = "text-chip font-bold text-brand";

export function BalanceBar({ showTopUp = true }) {
  const { data } = useWallet();
  const amount = (
    <button
      type="button"
      onClick={() => navigate("/balance")}
      className="text-[22px] font-bold leading-none text-brand"
    >
      {data ? walletMoney(data.available) : "—"}
    </button>
  );

  if (!showTopUp) {
    return (
      <div className="flex items-center justify-between gap-3">
        <span className={balanceLabelClass}>儲值金餘額</span>
        {amount}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <span className={balanceLabelClass}>儲值金餘額</span>
      <div className="flex shrink-0 items-center gap-2">
        {amount}
        <button
          type="button"
          onClick={() => navigate("/balance")}
          className="inline-flex h-8 items-center rounded-lg bg-brand px-3 text-chip font-medium text-white"
        >
          + 增值
        </button>
      </div>
    </div>
  );
}
