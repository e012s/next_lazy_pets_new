"use client";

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
export function OrderReportScreen({ id }) {
  const { order } = useMyOrderDetail(id);
  const short = order ? (order.kind === "repair" ? order.title : petShortTitle(order)) : "";
  return (
    <Screen title={reportScreenTitle(short)} showMenu flat>
      <OrderReport id={id} />
    </Screen>
  );
}

export default function OrderReport({ id }) {
  const { apply: applyService } = useOrderServiceLive();
  const needsRegistration = useNeedsRegistration();
  const { order, loading, error } = useMyOrderDetail(id);
  const done = order?.status === "done";
  const reports = useOrderReports(done ? id : "");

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
  /* 只讀檢視：相片 + 影片（API reports[].photos[]、videos[]），影片以網址副檔名辨識 */
  const photos = reports.list.flatMap((r) => reportRowMedia(r).map((m) => m.src));
  const live = {
    onSubmit: (payload) =>
      /* v1.13 訂單詳情 can_report：已指派給自己時為 true；沒有此欄位時照舊 */
      assignment.canReport === false
        ? Promise.resolve({ status: false, message: "此訂單暫時不能提交報告。" })
        : reportAndComplete(assignment.id, payload, assignment.logsComplete),
    initialPhotoUrls: done && photos.length ? photos : undefined,
    confirm: done
      ? undefined
      : {
          title: "確定完成服務並提交報告？",
          description: "提交後訂單將標記為已完成，無法撤回。",
          confirmLabel: "確定提交",
        },
  };
  const key = done ? `done-${photos.length}` : "edit";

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
