"use client";

import { iconSrc } from "@/icons/sources";
import ConfirmDialog from "@/components/ConfirmDialog";
import { ServiceIcon } from "@/components/orders/ServiceIcon";
import { navigate } from "@/library/navigation";
import { orderDetailPath, orderLogPath, orderReportPath, orderSupplementPath } from "@/services/functionService";
import { useEffect, useMemo, useState } from "react";
import { InPageLoading } from "@/components/Loading";
import { InfiniteScrollSentinel } from "@/components/InfiniteScrollSentinel";
import { ContactGuestLink } from "@/components/ContactGuestLink";
import { RegisteredData } from "@/components/RegisteredData";
import { CompletedOrderFilters } from "@/components/orders/CompletedOrderFilters";
import { ReviewStarRow } from "@/components/orders/ReviewStars";
import { resolveListReview, filterCompletedOrders, DONE_MONTH_FILTER_OPTIONS } from "@/services/orders";
import { MY_ORDER_TABS, useMyOrdersTab } from "@/context/MyOrdersTabContext";
import { useThirdPartyGlobal } from "@/context/ThirdPartyGlobalContext";
import { doneMonthParam, useMyOrders, useOrderServiceLive } from "@/hooks/useOrders";
import { skillIdFromGlobal } from "@/library/serviceSkills";

function openGoogleMaps(address) {
  const query = String(address ?? "").trim();
  if (!query) return;
  window.open(
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
    "_blank",
    "noopener,noreferrer",
  );
}
const TAB_COUNT_KEY = { today: "today", upcoming: "upcoming", done: "completed" };
const badgeClass = {
  alert: "bg-[#ffdcdb] text-[#d95959]",
  brand: "bg-[#0091b2] text-white",
  muted: "bg-[#eef0f2] text-[#797979]",
  ok: "bg-[#e7f6ee] text-[#1f8a4d]",
};
function KindIcon({ kind, serviceIcon }) {
  const repair = kind === "repair";
  return (
    <ServiceIcon
      src={serviceIcon}
      alt=""
      aria-hidden
      className={`inline-block shrink-0 object-contain ${repair ? "size-[60px]" : "size-[50px]"}`}
    />
  );
}
function DoneReviewSection({ review }) {
  const stars = review?.stars ?? 0;
  const text = review?.text ?? "";
  return (
    <Section icon="order-star" label="客人評價">
      {stars ? (
        <p className="flex flex-col items-start gap-2 text-[14px] leading-[23px] text-[#797979] sm:flex-row sm:items-center">
          <ReviewStarRow count={stars} labelled />
          {text ? <span className="min-w-0">「{text}」</span> : null}
        </p>
      ) : (
        <p className="text-[14px] leading-[23px] text-[#797979]">尚未評價</p>
      )}
    </Section>
  );
}
function orderSubtitleLine(order) {
  if (order.doneList?.subtitle) return order.doneList.subtitle;
  if (order.doneList?.reportsSent != null) {
    const unit = order.kind === "boarding" ? "日誌" : "報告";
    return `${order.doneList.reportsSent} 份${unit}已發送`;
  }
  return order.subtitle;
}

function myOrderCardView(order) {
  const isDone = order.tab === "done";
  const done = isDone ? order.doneList : null;
  return {
    isDone,
    compactDone: Boolean(isDone && (done?.compact || order.badge === "已結束")),
    payNote: (isDone ? done?.payNote : order.payNote) ?? "",
    payMain: (isDone && done?.payMain) || order.payMain,
    payLabel: (isDone && done?.payLabel) || "服務酬勞",
    scheduleLine: (isDone && done?.scheduleLine) || order.schedule,
    scheduleLabel: isDone ? "服務日期" : order.scheduleLabel,
    listReview: isDone ? resolveListReview(done) : null,
  };
}

function orderListBadgeClass(order, { isDone, compactDone }) {
  if (!isDone) {
    return `inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[12px] font-medium leading-5 tracking-[0.3px] ${badgeClass[order.badgeTone] ?? badgeClass.muted}`;
  }
  if (compactDone) {
    return "inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-full bg-[#eef0f2] px-3 text-[12px] font-medium leading-[17px] tracking-[0.3px] text-[#797979]";
  }
  return "inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full border border-[#c6ccd2] bg-white px-[10px] text-[12px] font-medium leading-[17px] tracking-[0.3px] text-[#797979]";
}

function OrderCardHeading({ order, compactDone }) {
  const title = (
    <>
      <h2 className="text-[16px] font-bold leading-6 text-[#4d5257]">
        {order.title} · {order.code}
      </h2>
      <p className="whitespace-pre-line text-[14px] font-normal leading-5 text-[#797979]">
        {orderSubtitleLine(order)}
      </p>
    </>
  );
  if (compactDone) {
    return <div className="flex min-w-0 flex-1 flex-col gap-1 text-left">{title}</div>;
  }
  return (
    <button
      type="button"
      onClick={() => navigate(orderDetailPath(order.id))}
      className="flex min-w-0 flex-1 flex-col gap-1 text-left"
    >
      {title}
    </button>
  );
}

const sectionIconSize = {
  "order-clock": "size-[13px]",
  "order-location": "size-[15px]",
};

function Section({ icon, label, children }) {
  return (
    <div className="flex w-full flex-col gap-[6px] border-t border-[#c6ccd2] pt-[14px] pb-[15px]">
      <div className="flex items-center gap-2">
        <span className="flex size-4 shrink-0 items-center justify-center">
          <img
            src={iconSrc[icon]}
            alt=""
            aria-hidden
            className={`${sectionIconSize[icon] ?? "size-4"} object-contain`}
          />
        </span>
        <p className="whitespace-nowrap text-[14px] font-bold leading-normal text-[#4d5257]">{label}</p>
      </div>
      <div className="min-w-0 pl-6">{children}</div>
    </div>
  );
}
export function MyOrdersTabs() {
  const { tab, setTab, doneMonth } = useMyOrdersTab();
  /* 角標用 API counts（不受當前 tab 影響） */
  /* counts（today、upcoming、completed）存在共用 store，任何 tab 的回應都會更新它 */
  const { counts } = useMyOrders(tab, {
    month: tab === "done" ? doneMonthParam(doneMonth ?? new Date().getMonth() + 1) : undefined,
  });

  return (
    <div
      className="grid h-[46px] w-full grid-cols-3 bg-[#4d5257] text-[14px]"
      role="tablist"
      aria-label="訂單分類"
    >
      {MY_ORDER_TABS.map((item) => {
        const active = tab === item.id;
        const count = Number(counts?.[TAB_COUNT_KEY[item.id] ?? item.id]) || 0;
        const label = `${item.label} · ${count}`;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setTab(item.id)}
            className={`h-full${active ? " font-bold text-white shadow-[inset_0_-3px_0_#28c6ed]" : " font-normal text-[#b9b9b9]"}`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export default function MyOrders() {
  const { tab, doneMonth, setDoneMonth, doneServiceFilter, setDoneServiceFilter } = useMyOrdersTab();
  const { global } = useThirdPartyGlobal();
  const { apply: applyService, start: startService } = useOrderServiceLive();
  const doneServiceApi =
    tab === "done" && doneServiceFilter !== "all"
      ? skillIdFromGlobal(global, doneServiceFilter)
      : undefined;
  const activeDoneMonth = doneMonth ?? new Date().getMonth() + 1;
  const { orders, loading, loaded, error, hasMore, loadMore } = useMyOrders(tab, {
    service: doneServiceApi,
    month: tab === "done" ? doneMonthParam(activeDoneMonth) : undefined,
  });
  const [actionError, setActionError] = useState("");
  const [starting, setStarting] = useState("");
  const [startConfirmId, setStartConfirmId] = useState("");

  async function start(orderId) {
    if (starting) return;
    /* v1.13 訂單詳情 can_start：只有明確為 false 才不開始（列表沒有此欄位時照舊） */
    if (orders.find((o) => o.id === orderId)?.canStart === false) {
      setStartConfirmId("");
      setActionError("只可於服務當日開始服務");
      return;
    }
    setStarting(orderId);
    setActionError("");
    let res;
    try {
      res = await startService(orderId);
    } catch {
      res = null;
    } finally {
      setStarting("");
    }
    if (res?.status !== true) setActionError(res?.message || "開始服務失敗");
  }
  useEffect(() => {
    if (doneMonth == null) {
      setDoneMonth(new Date().getMonth() + 1);
    }
  }, [doneMonth, setDoneMonth]);

  const visible = useMemo(() => {
    const base =
      tab !== "done"
        ? orders.filter((item) => item.tab === tab)
        /* 月份已由 retrieve_third_party_my_orders 的 month（按 service_date）篩選，前端不再按 completed_date 月份重篩 */
        : filterCompletedOrders(orders, {});
    return base.map((item) => applyService(item));
  }, [orders, tab, activeDoneMonth, applyService]);
  return (
    <div className="flex flex-col gap-5 px-[15px] pt-5 pb-[30px]">
      <RegisteredData afterRegistered="即可查看訂單。">
        {tab === "done" ? (
          <CompletedOrderFilters
            month={activeDoneMonth}
            monthOptions={DONE_MONTH_FILTER_OPTIONS}
            serviceId={doneServiceFilter}
            onMonthChange={setDoneMonth}
            onServiceChange={setDoneServiceFilter}
          />
        ) : null}
        {actionError ? (
          <p role="alert" className="text-center text-[13px] text-[#d95959]">{actionError}</p>
        ) : null}
        {!loaded && loading ? (
          <InPageLoading label="載入訂單…" minHeight={false} className="min-h-[min(40vh,320px)]" />
        ) : error && visible.length === 0 ? (<p className="rounded-[8px] border border-[#c6ccd2] bg-white px-4 py-10 text-center text-[14px] leading-normal text-[#d95959]">{error}</p>) : visible.length === 0 ? (<p className="rounded-[8px] border border-[#c6ccd2] bg-white px-4 py-10 text-center text-[14px] leading-normal text-[#797979]">這個分類未有訂單</p>) : (visible.map((order) => {
          const {
            isDone,
            compactDone,
            payNote,
            payMain,
            payLabel,
            scheduleLine,
            scheduleLabel,
            listReview,
          } = myOrderCardView(order);
          const badgeCls = orderListBadgeClass(order, { isDone, compactDone });
          const actionsFullWidth = order.tab === "upcoming" || order.tab === "done";

          return (<article key={order.id} className="flex w-full flex-col gap-[6px] rounded-[8px] border border-[#c6ccd2] bg-white p-5">
          <div className={`flex w-full items-start gap-[14px]${compactDone ? "" : " pb-[6px]"}`}>
            <KindIcon kind={order.kind} serviceIcon={order.serviceIcon} />
            <OrderCardHeading order={order} compactDone={compactDone} />
            <span className={badgeCls}>
              {order.badge}
            </span>
          </div>
          {compactDone ? null : (
          <>
            <Section icon="budget" label={payLabel}>
              <p className="flex min-h-[29px] flex-wrap items-baseline">
                <span className="text-[20px] font-bold leading-[29px] text-[#0091b2]">{payMain}</span>
                {payNote ? (
                  <span className="text-[14px] font-normal leading-[21px] text-[#797979]">{"\u3000·\u3000"}{payNote}</span>
                ) : null}
              </p>
            </Section>
            <Section icon="order-clock" label={scheduleLabel}>
              <p className="text-[14px] leading-[23px] text-[#797979]">{scheduleLine}</p>
            </Section>
            {isDone ? (
              <DoneReviewSection review={listReview} />
            ) : (
              <Section icon="order-location" label={order.placeLabel}>
                <p className="text-[14px] leading-normal text-[#797979]">{order.place}</p>
                <button
                  type="button"
                  onClick={() => openGoogleMaps(order.mapQuery || order.place)}
                  className="mt-[10px] inline-flex h-10 items-center justify-center rounded-[8px] bg-[#0091b2] px-[18px] text-[14px] font-bold leading-normal text-white transition active:bg-brand-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  查看地圖
                </button>
              </Section>
            )}
          <div className={actionsFullWidth ? "w-full pt-[14px]" : "grid w-full grid-cols-2 gap-[14px] pt-[14px]"}>
            {actionsFullWidth ? (
              <>
              <button
                type="button"
                onClick={() => navigate(orderDetailPath(order.id))}
                className="inline-flex h-[44px] w-full items-center justify-center rounded-[8px] border border-[#0091b2] bg-white px-4 text-center text-[16px] font-bold leading-[21px] text-[#0091b2] transition active:bg-brand-outline-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                {order.tab === "done" ? "查看訂單詳情及報告" : "查看訂單詳情"}
              </button>
            {order.tab === "done" ? (
              /* 已完成訂單：再提交一份補充說明（store_order_report，後端自動記為補充） */
              <button
                type="button"
                onClick={() => navigate(orderSupplementPath(order.id))}
                className="mt-[8px] inline-flex h-[44px] w-full items-center justify-center rounded-[8px] border border-[#0091b2] bg-white px-4 text-center text-[16px] font-bold leading-[21px] text-[#0091b2] transition active:bg-brand-outline-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                補充說明
              </button>
            ) : null}
              </>
            ) : (
              <>
                <ContactGuestLink orderId={order.id} phoneNumber={order.contactPhone} className="inline-flex h-[44px] w-full items-center justify-center rounded-[8px] border border-[#0091b2] bg-white px-4 text-center text-[16px] font-bold leading-[21px] text-[#0091b2] transition active:bg-brand-outline-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand" />
                {order.kind === "boarding" ? (
                  <button
                    type="button"
                    onClick={() => navigate(orderLogPath(order.id))}
                    className="inline-flex h-[44px] w-full items-center justify-center rounded-[8px] border border-[#0091b2] bg-white px-4 text-center text-[16px] font-bold leading-[21px] text-[#0091b2] transition active:bg-brand-outline-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  >
                    更新日誌
                  </button>
                ) : order.status === "in_progress" ? (
                  <button type="button" onClick={() => navigate(orderReportPath(order.id))} className="inline-flex h-[44px] w-full items-center justify-center rounded-[8px] border border-[#0091b2] bg-white px-4 text-center text-[16px] font-bold leading-[21px] text-[#0091b2] transition active:bg-brand-outline-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                    提交報告
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setStartConfirmId(order.id)}
                    disabled={starting === order.id}
                    aria-busy={starting === order.id}
                    className="inline-flex h-[44px] w-full items-center justify-center rounded-[8px] border border-[#0091b2] bg-white px-4 text-center text-[16px] font-bold leading-[21px] text-[#0091b2] transition active:bg-brand-outline-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  >
                    開始服務
                  </button>
                )}
              </>
            )}
          </div>
          {order.tab === "today" ? (
            <button
              type="button"
              onClick={() => navigate(orderDetailPath(order.id))}
              className="mt-[8px] inline-flex h-[44px] w-full items-center justify-center rounded-[8px] border border-[#0091b2] bg-white px-4 text-center text-[16px] font-bold leading-[21px] text-[#0091b2] transition active:bg-brand-outline-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              查看訂單詳情
            </button>
          ) : null}
          </>
          )}
        </article>);
        }))}
        <InfiniteScrollSentinel
          enabled={hasMore && visible.length > 0 && !error}
          loading={loading && loaded}
          onLoadMore={loadMore}
        />
      </RegisteredData>
      <ConfirmDialog
        open={Boolean(startConfirmId)}
        title="確定開始服務？"
        description="將記錄開始時間並通知客人。"
        confirmLabel="確定開始"
        busy={Boolean(starting)}
        onCancel={() => setStartConfirmId("")}
        onConfirm={async () => {
          await start(startConfirmId);
          setStartConfirmId("");
        }}
      />
    </div>
  );
}
