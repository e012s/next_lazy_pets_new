"use client";

import { InPageLoading } from "@/components/Loading";
import { RegisterDataPrompt, useNeedsRegistration } from "@/components/RegisteredData";
import { useOrderDetail } from "@/hooks/useOrders";
import MyOrderDetail from "@/pages/orders/MyOrderDetail";
import PetCompletedDetail from "@/pages/orders/PetCompletedDetail";
import PoolOrderDetail from "@/pages/orders/PoolOrderDetail";

/**
 * Single entry: pass `orderId` only. 資料來自我的訂單／訂單池（useOrderDetail），沒有就顯示訊息。
 * @param {{ orderId: string }} props
 */
export default function OrderDetailScreen({ orderId }) {
  const needsRegistration = useNeedsRegistration();
  const { loading, error, data } = useOrderDetail(orderId);

  if (needsRegistration) {
    return (
      <div className="space-y-3 px-5 py-4">
        <RegisterDataPrompt afterRegistered="即可查看訂單。" />
      </div>
    );
  }

  if (loading) {
    return (
      <InPageLoading
        label="載入訂單…"
        minHeight={false}
        className="min-h-[min(40vh,320px)]"
      />
    );
  }

  if (!data) {
    return (
      <p className="px-4 py-8 text-sm text-[#797979]">{error || "找不到這張訂單。"}</p>
    );
  }

  if (data.phase === "completed") {
    return <PetCompletedDetail order={data.order} />;
  }

  if (data.phase === "assigned") {
    return <MyOrderDetail order={data.order} />;
  }

  return (
    <PoolOrderDetail
      key={orderId}
      orderId={orderId}
      model={data.model}
      layout={data.layout}
    />
  );
}