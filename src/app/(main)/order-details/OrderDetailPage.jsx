"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { routeParamId } from "@/services/functionService";
import { Screen } from "@/components/Screen";
import OrderDetailScreen from "@/pages/orders/OrderDetailScreen";

function OrderDetailInner() {
  const searchParams = useSearchParams();
  const backHref = searchParams.get("back") || "/find";
  const orderId = routeParamId(searchParams.get("id"), null);

  return (
    <Screen title="訂單詳情" backHref={backHref}>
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