"use client";

import { useSearchParams } from "next/navigation";
import { Screen } from "@/components/Screen";
import WalletPay from "@/pages/wallet/WalletPay";

export default function WalletPayScreen() {
  const searchParams = useSearchParams();
  const parsed = Number(searchParams.get("amount"));
  const amount = Number.isFinite(parsed) ? parsed : 0;
  /* 優惠碼 has no backend API yet: never any bonus. */
  return (
    <Screen title="付款方式" backHref="/balance/topup">
      <WalletPay amount={amount} bonus={0} />
    </Screen>
  );
}
