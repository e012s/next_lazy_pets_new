"use client";

import { useRouter } from "next/navigation";
import { InPageLoading } from "@/components/Loading";
import { Screen } from "@/components/Screen";
import { boardingDailyLogFields, isReportWithdrawn, petName } from "@/services/orders";
import { submitMyOrderReport, useMyOrderDetail, useOrderReports } from "@/hooks/useOrders";
import { RegisterDataPrompt, useNeedsRegistration } from "@/components/RegisteredData";
import ServiceReport from "@/components/ServiceReport";

/** 標題跟原版一樣：「今日日誌 · 波波寄宿」 */
/** 返回上一頁（例如主頁「待處理」）；直接開啟（沒有上一頁）時回我的訂單 */
function useBackOrOrders() {
  const router = useRouter();
  return () => {
    if (window.history.length > 1) router.back();
    else router.push("/orders");
  };
}

export function OrderDailyLogScreen({ id }) {
  const goBack = useBackOrOrders();
  const { order } = useMyOrderDetail(id);
  const name = order?.kind === "boarding" ? petName(order) : "";
  return (
    <Screen title={name ? `今日日誌 · ${name}寄宿` : "今日日誌"} onBack={goBack} showMenu flat>
      <OrderDailyLog id={id} />
    </Screen>
  );
}

/** 寄宿 更新日誌：每次發送 = 一筆報告（store_order_report），不會完成訂單 */
export default function OrderDailyLog({ id }) {
  const { order: assignment, loading, error } = useMyOrderDetail(id);
  const reports = useOrderReports(id);
  const needsRegistration = useNeedsRegistration();
  if (needsRegistration) {
    return (
      <div className="px-5 py-4">
        <RegisterDataPrompt afterRegistered="即可查看訂單。" />
      </div>
    );
  }
  if (loading) {
    return <InPageLoading label="載入日誌…" minHeight={false} className="min-h-[min(40vh,320px)]" />;
  }
  if (!assignment || assignment.kind !== "boarding") {
    return <p className="px-4 py-8 text-sm text-[#797979]">{error || "找不到這張寄宿訂單。"}</p>;
  }
  /* 寄宿：日誌要發到今日那一晚（detail.log_order_id），沒有就用本頁訂單 */
  const logOrderId = reports.detail?.log_order_id ?? assignment.id;
  /* v1.13 detail.nights[].can_log：目標那一晚（log_order_id）是否可上傳日誌；沒有此欄位時照舊 */
  const nights = Array.isArray(reports.detail?.nights) ? reports.detail.nights : [];
  const logNight = nights.find((n) => String(n?.order_id) === String(logOrderId));
  const canLog = logNight ? !(logNight.can_log === false || logNight.can_log === 0) : true;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  /* 今日有無未撤回日誌（created_at 為今天）；撤回的不算，不用 log_due（只代表超時提醒） */
  const list = Array.isArray(logNight?.reports) ? logNight.reports : reports.list;
  const hasLog = list.some((r) => !isReportWithdrawn(r) && String(r.created_at ?? "").startsWith(today));
  const log = { pending: !hasLog, ...assignment.dailyLog };
  return (
    <ServiceReport
      dailyLog
      variant="pet"
      {...boardingDailyLogFields(assignment, log)}
      statusTone={log.pending === false ? "started" : "pending"}
      statusTitle={log.pending === false ? "今日已更新" : "今日未更新"}
      onSubmit={(payload) =>
        canLog
          ? submitMyOrderReport(logOrderId, payload)
          : Promise.resolve({ status: false, message: "這一晚暫時不能上傳日誌。" })
      }
    />
  );
}
