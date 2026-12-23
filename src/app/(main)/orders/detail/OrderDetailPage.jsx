"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { routeParamId } from "@/services/functionService";
import { Screen } from "@/components/Screen";
import OrderDetailScreen from "@/pages/orders/OrderDetailScreen";

function OrderDetailInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  /* 返回上一頁；直接開啟（沒有上一頁）時回我的訂單 */
  function goBack() {
    if (window.history.length > 1) router.back();
    else router.push("/orders");
  }
  const orderId = routeParamId(searchParams.get("id"), null);

  return (
    <Screen title="訂單詳情" onBack={goBack}>
      <OrderDetailScreen orderId={orderId} />
    </Screen>
  );
}

export default function OrderDetailPage() {
  return (
    <Suspense fallback={null}>
      <OrderDetailInner />
    </Suspense>
  );
}