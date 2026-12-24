"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { InPageLoading } from "@/components/Loading";
import { Screen } from "@/components/Screen";
import { RegisterDataPrompt, useNeedsRegistration } from "@/components/RegisteredData";
import ServiceReport from "@/components/ServiceReport";
import {
  petReportFields,
  petShortTitle,
  repairReportFields,
  reportRowMedia,
  reportScreenTitle,
} from "@/services/orders";
import {
  completeMyOrder,
  submitMyOrderReport,
  useMyOrderDetail,
  useOrderReports,
  useOrderServiceLive,
} from "@/hooks/useOrders";

/** 提交報告 = 上傳報告（store_order_report）→ 完成服務（complete_online_order） */
async function reportAndComplete(orderId, payload, logsComplete) {
  const res = await submitMyOrderReport(orderId, payload);
  if (res?.status !== true) return res;
  if (logsComplete === false) return { status: false, message: "請先更新每日日誌" };
  return completeMyOrder(orderId);
}

/** 標題跟原版一樣：「今日服務 ・ 豆豆散步」／「今日服務 ・ 冷氣維修」 */
/** 返回上一頁；直接開啟（沒有上一頁）時回我的訂單 */
function useBackOrOrders() {
  const router = useRouter();
  return () => {
    if (window.history.length > 1) router.back();
    else router.push("/orders");
  };
}

export function OrderReportScreen({ id }) {
  const goBack = useBackOrOrders();
  const { order } = useMyOrderDetail(id);
  const supplement = useSearchParams().get("supplement") === "1";
  const short = order ? (order.kind === "repair" ? order.title : petShortTitle(order)) : "";
  return (
    <Screen title={supplement ? "補充說明" : reportScreenTitle(short)} onBack={goBack} showMenu flat>
      <OrderReport id={id} />
    </Screen>
  );
}

export default function OrderReport({ id }) {
  const { apply: applyService } = useOrderServiceLive();
  const needsRegistration = useNeedsRegistration();
  const { order, loading, error } = useMyOrderDetail(id);
  const done = order?.status === "done";
  /* 已完成訂單的「補充說明」：顯示提交表單，只上傳補充報告，不再完成訂單 */
  const supplement = useSearchParams().get("supplement") === "1" && done;
  const reports = useOrderReports(done && !supplement ? id : "");

  if (needsRegistration) {
    return (
      <div className="px-5 py-4">
        <RegisterDataPrompt afterRegistered="即可查看訂單。" />
      </div>
    );
  }
  if (loading) {
    return <InPageLoading label="載入訂單…" minHeight={false} className="min-h-[min(40vh,320px)]" />;
  }
  if (!order) {
    return <p className="px-4 py-8 text-sm text-[#797979]">{error || "找不到這張訂單。"}</p>;
  }

  const assignment = applyService(order);
  /* 方案 1：寵物單提交報告只上傳，不自動完成；完成由詳情頁「完成訂單」按鈕處理。維修單照舊提交後完成 */
  const petOnly = assignment.kind !== "repair";
  /* 只讀檢視：相片 + 影片（API reports[].photos[]、videos[]），影片以網址副檔名辨識 */
  const photos = reports.list.flatMap((r) => reportRowMedia(r).map((m) => m.src));
  const live = supplement
    ? {
        supplement: true,
        readOnly: false,
        statusTitle: "已完成服務",
        ctaLabel: "提交補充說明",
        footerHint: "補充說明會即時發送俾客人",
        successTitle: "補充說明已提交",
        successBody: "補充說明已發送俾客人。",
        /* 已完成的訂單只上傳報告（後端自動記為補充），不再呼叫完成訂單 */
        onSubmit: ({ message }) => submitMyOrderReport(assignment.id, { message, photos: [], videos: [] }),
        confirm: {
          title: "確定提交補充說明？",
          description: "提交後補充說明會發送俾客人。",
          confirmLabel: "確定提交",
        },
      }
    : {
    onSubmit: (payload) =>
      /* v1.13 訂單詳情 can_report：已指派給自己時為 true；沒有此欄位時照舊 */
      assignment.canReport === false
        ? Promise.resolve({ status: false, message: "此訂單暫時不能提交報告。" })
        : petOnly
          ? submitMyOrderReport(assignment.id, payload)
          : reportAndComplete(assignment.id, payload, assignment.logsComplete),
    initialPhotoUrls: done && photos.length ? photos : undefined,
    ...(petOnly
      ? {
          minPhotos: 1,
          photoRangeLabel: "（1–4 個，必填）",
          ctaLabel: "提交報告",
          footerHint: "客人即時收到",
          successBody: "相片同留言已發送俾客人。",
        }
      : {}),
    confirm: done
      ? undefined
      : petOnly
      ? {
          title: "確定提交報告？",
          description: "提交後報告會即時發送俾客人。",
          confirmLabel: "確定提交",
        }
      : {
          title: "確定完成服務並提交報告？",
          description: "提交後訂單將標記為已完成，無法撤回。",
          confirmLabel: "確定提交",
        },
  };
  const key = supplement ? "supplement" : done ? `done-${photos.length}` : "edit";

  if (assignment.kind === "repair") {
    return (
      <ServiceReport
        key={key}
        variant="repair"
        allowVideo
        {...repairReportFields({ ...assignment, pay: assignment.pay ?? assignment.payMain })}
        {...live}
      />
    );
  }
  return <ServiceReport key={key} variant="pet" allowVideo {...petReportFields(assignment)} {...live} />;
}
