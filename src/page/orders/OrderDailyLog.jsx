"use client";

import { useRouter } from "next/navigation";
import { InPageLoading } from "@/components/Loading";
import { Screen } from "@/components/Screen";
import { isReportWithdrawn, petName } from "@/services/orders";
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
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const updatedToday = reports.list.some((r) => !r.withdrawn && String(r.created_at ?? "").startsWith(today));
  /* 寄宿：API detail 有 log_due 就跟它（今日日誌是否待更新），否則沿用上面的判斷 */
  const logDue = reports.detail?.log_due;
  const pending = logDue === true || logDue === 1 ? true : logDue === false || logDue === 0 ? false : !updatedToday;
  const log = { pending, ...assignment.dailyLog };
  /* 寄宿：日誌要發到今日那一晚（detail.log_order_id），沒有就用本頁訂單 */
  const logOrderId = reports.detail?.log_order_id ?? assignment.id;
  /* v1.13 detail.nights[].can_log：今日那一晚（log_order_id）是否可上傳日誌；沒有此欄位時照舊 */
  const nights = Array.isArray(reports.detail?.nights) ? reports.detail.nights : [];
  const logNight = nights.find((n) => String(n?.order_id) === String(logOrderId));
  const canLog = logNight ? !(logNight.can_log === false || logNight.can_log === 0) : true;
  return (
    <ServiceReport
      variant="pet"
      id={assignment.id}
      bannerWhen={log.bannerWhen ?? assignment.schedule}
      statusBadge={log.statusBadge ?? "寄宿中"}
      bannerDetail={log.bannerDetail ?? assignment.subtitle}
      statusTone={log.pending === false ? "started" : "pending"}
      statusTitle={log.pending === false ? "今日已更新" : "今日未更新"}
      statusSubtitle="請於今晚 22:00 前最少更新 1 次"
      photoSectionTitle="上載相片／影片"
      photoRangeLabel="（1–4 個，必填）"
      photoHint="客人即時見到 · 影片最大 15MB"
      photoLabels={["相片", "相片", "相片", "相片"]}
      minPhotos={1}
      placeholderPhotos
      allowVideo
      initialPhotos={log.initialPhotos ?? 0}
      messageLabel="給客人留言"
      messagePlaceholder="例如：今日食晒早晚餐，行咗兩次 30 分鐘。"
      defaultMessage={log.defaultMessage ?? ""}
      ctaLabel="發送今日日誌"
      confirm={{ title: "確定發送今日日誌？", description: "日誌會即時發送給客人。", confirmLabel: "確定發送" }}
      footerHint={"客人即時收到\n退房後訂單先完成，入下月 7 號結算"}
      successTitle="日誌已發送"
      successBody={
        <>
          相片同留言已發送俾客人。
          <br />
          退房後訂單先完成，酬勞入下月 7 號結算。
        </>
      }
      backHref="/orders"
      onSubmit={(payload) =>
        canLog
          ? submitMyOrderReport(logOrderId, payload)
          : Promise.resolve({ status: false, message: "這一晚暫時不能上傳日誌。" })
      }
    />
  );
}
