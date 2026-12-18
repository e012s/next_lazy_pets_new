"use client";

import { useEffect, useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { navigate } from "@/library/navigation";
import { iconSrc } from "@/icons/sources";
import { FeeCard, InfoRow, orderDetailCardClass } from "@/components/OrderBlocks";
import { PhotoRow } from "@/components/PhotoRow";
import { ShellNotice } from "@/components/ShellNotice";
import { useRepairQuote } from "@/components/repair/RepairQuoteProvider";
import { QUOTE_SUBMITTED_EVENT } from "@/components/repair/RepairQuoteBottomSheet";
import { OrderDetailHeaderIcon } from "@/components/orders/detail/OrderDetailHeaderIcon";
import { retrieve_third_party_order_detail } from "@/actions/Authenticate";
import { useAcceptOrder, useMyQuote } from "@/hooks/useOrders";
import {
  isRepairQuoteFull,
  pickQuote,
  quoteCustomerMessage,
  quotePriceLabel,
  quoteSuggestedVisit,
} from "@/services/orders";
import AcceptSuccess from "@/pages/tasks/AcceptSuccess";

const detailEase = "duration-500 ease-[cubic-bezier(0.33,1,0.68,1)]";
const detailGridMotion = `grid transition-[grid-template-rows] ${detailEase} motion-reduce:transition-none motion-reduce:duration-0`;
const detailFadeMotion = `transition-opacity ${detailEase} motion-reduce:transition-none motion-reduce:duration-0`;
const chevronMotion = `transition-transform ${detailEase} motion-reduce:transition-none motion-reduce:duration-0`;

/**
 * Find-task pool detail (pre-accept). `model` = poolDetailModel(訂單池卡片)。
 * @param {{ orderId: string; model: object; layout?: string }} props
 */
export default function PoolOrderDetail({ orderId, model, layout = "pet" }) {
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [justQuoted, setJustQuoted] = useState(false);
  const [acceptConfirmOpen, setAcceptConfirmOpen] = useState(false);
  /* 報價成功後重新讀取的詳情 can_quote（null＝未重讀，沿用 model 的值） */
  const [refetchedCanQuote, setRefetchedCanQuote] = useState(null);
  const { openQuote } = useRepairQuote();
  const { accept, accepting, error: acceptError, accepted, clearAccepted } = useAcceptOrder();
  const { quote: apiQuote } = useMyQuote(orderId);
  const repair = layout === "repair";
  const boarding = layout === "boarding";
  const headerKind = repair ? "repair" : boarding ? "boarding" : "walk";
  /* 詳情接口 can_quote（維修）／can_accept（寵物）：true 可按、false 不可按；null（詳情未載入或列表後備）沿用原本判斷 */
  const canQuote = refetchedCanQuote ?? (typeof model?.canQuote === "boolean" ? model.canQuote : null);
  const canAccept = typeof model?.canAccept === "boolean" ? model.canAccept : null;
  const hasQuoted = Boolean(model?.card?.hasQuoted);
  const quoted =
    justQuoted || (repair && canQuote === false ? hasQuoted : canQuote === true ? false : hasQuoted);
  const full =
    !quoted && (repair && canQuote !== null ? canQuote === false : isRepairQuoteFull(model?.card));
  const acceptBlocked = !repair && canAccept === false;
  const quote = pickQuote(model?.card?.raw?.my_quote, apiQuote);

  useEffect(() => {
    const onQuoted = (event) => {
      const id = String(event.detail?.id ?? "");
      if (!id) return;
      if (
        id === String(orderId) ||
        id === String(model?.card?.id ?? "") ||
        id === String(model?.code ?? "")
      ) {
        setJustQuoted(true);
        /* 報價成功後重讀詳情，更新 can_quote */
        retrieve_third_party_order_detail({ order_id: orderId }).then((res) => {
          const v = res?.status === true ? res.data?.can_quote : undefined;
          if (v === true || v === 1 || v === "1") setRefetchedCanQuote(true);
          else if (v === false || v === 0 || v === "0") setRefetchedCanQuote(false);
        });
      }
    };
    window.addEventListener(QUOTE_SUBMITTED_EVENT, onQuoted);
    return () => window.removeEventListener(QUOTE_SUBMITTED_EVENT, onQuoted);
  }, [orderId, model?.card?.id, model?.code]);

  if (!model) {
    return <p className="px-4 py-8 text-sm text-[#797979]">找不到這張訂單。</p>;
  }

  return (
    <div className="space-y-3 px-5 py-4">
      <section className="px-1">
        <div className="flex gap-3">
          <OrderDetailHeaderIcon kind={headerKind} serviceIcon={model.serviceIcon} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[15px] font-medium text-[#4d5257]">
                {model.title} · #{model.code}
              </h2>
              <button
                type="button"
                aria-expanded={detailsOpen}
                aria-label={detailsOpen ? "收起訂單詳情" : "展開訂單詳情"}
                onClick={() => setDetailsOpen((open) => !open)}
                className="shrink-0 text-chevron"
              >
                <i
                  className={`f7-icons size-5 ${chevronMotion} ${!detailsOpen ? " -rotate-180" : ""}`}
                  aria-hidden
                >
                  chevron_down
                </i>
              </button>
            </div>
            {model.metaLines.map((line, index) => (
              <p
                key={line}
                className={`text-[13px] leading-5 text-[#797979] ${index === 0 ? " mt-1" : " mt-0.5"} ${boarding && index === 1 ? " text-[#0091b2]" : ""}`}
              >
                {line}
              </p>
            ))}
          </div>
        </div>
      </section>

      {model.notice ? <ShellNotice>{model.notice}</ShellNotice> : null}

      <section className={orderDetailCardClass}>
        <div
          className={`${detailGridMotion} ${detailsOpen ? " grid-rows-[0fr]" : " grid-rows-[1fr]"}`}
        >
          <div
            className={`min-h-0 overflow-hidden ${detailFadeMotion} ${detailsOpen ? " opacity-0" : " opacity-100"}`}
          >
            <button
              type="button"
              aria-expanded={false}
              aria-label="展開訂單詳情"
              onClick={() => setDetailsOpen(true)}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <span className="text-[15px] font-medium text-[#4d5257]">訂單詳情</span>
              <i
                className={`f7-icons size-5 shrink-0 -rotate-180 text-chevron ${chevronMotion}`}
                aria-hidden
              >
                chevron_down
              </i>
            </button>
          </div>
        </div>

        <div
          className={`${detailGridMotion} ${detailsOpen ? " grid-rows-[1fr]" : " grid-rows-[0fr]"}`}
        >
          <div
            className={`min-h-0 overflow-hidden ${detailFadeMotion} ${detailsOpen ? " opacity-100 delay-75" : " opacity-0"}`}
          >
            <div className="space-y-0">
              <div className="divide-y divide-[#eef0f3]">
                {repair && quoted ? (
                  <QuotedRepairRows
                    quote={quote}
                    budgetLabel={model.card?.budgetLabel}
                    rows={model.rows}
                  />
                ) : (
                  model.rows.map((row) => (
                    <div key={row.label} className="py-3 first:pt-0">
                      <InfoRow icon={row.icon} label={row.label} value={row.value} />
                    </div>
                  ))
                )}
              </div>
              {(model.photos?.length ?? 0) > 0 || (model.photoCount ?? 0) > 0 ? (
                <div className="border-t border-[#eef0f3] pt-3">
                  <PhotoRow count={model.photoCount} photos={model.photos} />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {model.fee ? (
        <FeeCard
          orderTotal={model.fee.orderTotal}
          orderTotalLabel={model.fee.orderTotalLabel}
          platformFee={model.fee.platformFee}
          income={model.fee.income}
          incomeLabel={model.fee.incomeLabel}
          incomeFormula={model.fee.incomeFormula}
          payoutNote={model.fee.payoutNote}
        />
      ) : null}

      <div>
        {repair ? (
          quoted ? (
            <span
              className="inline-flex h-11 w-full items-center justify-center gap-1 rounded-xl bg-[#e8ecef] px-4 text-title font-medium text-muted pointer-events-none"
              aria-disabled="true"
            >
              已報價
            </span>
          ) : (
            <button
              type="button"
              className={"inline-flex h-11 w-full items-center justify-center gap-1 rounded-xl bg-brand px-4 text-title font-medium text-white transition active:bg-brand-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand" + (full ? " pointer-events-none opacity-50" : "")}
              disabled={full}
              onClick={() => openQuote(model.card)}
            >
              確認接單
              <i className="f7-icons size-4" aria-hidden>
                chevron_right
              </i>
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={() =>
              model.card?.orderIds?.length
                ? setAcceptConfirmOpen(true)
                : navigate(model.confirmHref, "replace")
            }
            disabled={accepting || acceptBlocked}
            aria-busy={accepting}
            className={"inline-flex h-11 w-full items-center justify-center gap-1 rounded-xl bg-brand px-4 text-title font-medium text-white transition active:bg-brand-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand" + (acceptBlocked ? " pointer-events-none opacity-50" : "")}
          >
            確認接單
            <i className="f7-icons size-4" aria-hidden>
              chevron_right
            </i>
          </button>
        )}
        {acceptError ? (
          <p role="alert" className="mt-2 text-center text-caption text-[#c0392b]">
            {acceptError}
          </p>
        ) : null}
      </div>
      {accepted ? (
        <AcceptSuccess
          success={accepted}
          onClose={() => {
            clearAccepted();
            navigate("/find", "replace");
          }}
        />
      ) : null}
      <ConfirmDialog
        open={acceptConfirmOpen}
        title="確定接受此訂單？"
        description="接單後將為你保留此訂單，請準時提供服務。"
        confirmLabel="確定接單"
        busy={accepting}
        onCancel={() => setAcceptConfirmOpen(false)}
        onConfirm={async () => {
          await accept(model.card.orderIds, model.card.kind);
          setAcceptConfirmOpen(false);
        }}
      />
    </div>
  );
}


function QuotedRepairRows({ quote, budgetLabel, rows }) {
  const quoteMain = quotePriceLabel(quote);
  const quoteBudget = budgetLabel ? `客人預算 ${budgetLabel}` : "";
  const suggestedVisit = quoteSuggestedVisit(quote);
  const message = quoteCustomerMessage(quote);
  const rest = (rows ?? []).filter((row) => row.label !== "客人預算");

  return (
    <>
      <div className="py-3 first:pt-0">
        <div className="flex gap-3">
          <img
            src={iconSrc["budget"]}
            alt=""
            aria-hidden
            className="mt-1 size-4 shrink-0 object-contain"
          />
          <div className="min-w-0">
            <p className="text-[14px] font-bold text-[#4d5257]">你的報價</p>
            <p className="text-[14px] leading-6">
              <span className="font-bold text-[#0091b2]">{quoteMain}</span>
              {quoteBudget ? (
                <span className="text-[#797979]">{" "}· {quoteBudget}</span>
              ) : null}
            </p>
          </div>
        </div>
      </div>
      {suggestedVisit ? (
        <div className="py-3">
          <InfoRow icon="clock" label="建議上門時間" value={suggestedVisit} />
        </div>
      ) : null}
      {message ? (
        <div className="py-3">
          <InfoRow icon="plus" label="給客人的留言" value={message} />
        </div>
      ) : null}
      {rest.map((row) => (
        <div key={row.label} className="py-3">
          <InfoRow icon={row.icon} label={row.label} value={row.value} />
        </div>
      ))}
    </>
  );
}
