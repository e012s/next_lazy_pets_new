"use client";

import { useSearchParams } from "next/navigation";
import { Screen } from "@/components/Screen";
import WalletSuccess from "@/pages/wallet/WalletSuccess";

function numberParam(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export default function WalletSuccessScreen() {
  const searchParams = useSearchParams();
  return (
    <Screen title="增值成功" backHref="/balance">
      <WalletSuccess
        amount={numberParam(searchParams.get("amount")) ?? 0}
        available={numberParam(searchParams.get("available"))}
        trxno={searchParams.get("trxno") ?? ""}
        paymentLabel={searchParams.get("pay") || undefined}
        time={searchParams.get("at") ?? ""}
      />
    </Screen>
  );
}
