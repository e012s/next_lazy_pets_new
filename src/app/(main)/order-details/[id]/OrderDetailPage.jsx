"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { routeParamId } from "@/services/functionService";
import { Screen } from "@/components/Screen";
import OrderDetailScreen from "@/pages/orders/OrderDetailScreen";

function OrderDetailInner({ orderId: paramId }) {
  const searchParams = useSearchParams();
  const backHref = searchParams.get("back") || "/find";
  const orderId = routeParamId(searchParams.get("id"), paramId);

  return (
    <Screen title="訂單詳情" backHref={backHref}>
      <OrderDetailScreen orderId={orderId} />
    </Screen>
  );
}

export default function OrderDetailPage({ orderId }) {
  return (
    <Suspense fallback={null}>
      <OrderDetailInner orderId={orderId} />
    </Suspense>
  );
}