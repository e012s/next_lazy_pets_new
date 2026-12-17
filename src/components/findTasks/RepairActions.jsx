"use client";

import { navigate } from "@/library/navigation";
import { orderDetailPath } from "@/services/functionService";
import { useRepairQuote } from "@/components/repair/RepairQuoteProvider";
import { isRepairQuoteFull } from "@/services/orders";

const outlineBtn =
  "inline-flex h-11 w-full min-w-0 flex-1 items-center justify-center rounded-lg border border-brand bg-white px-4 text-field font-medium text-brand transition active:bg-[#f4fbfd] max-[375px]:flex-none";
const primaryBtn =
  "inline-flex h-11 w-full min-w-0 flex-1 items-center justify-center rounded-lg bg-brand px-4 text-field font-medium text-white transition active:bg-[#007a96] max-[375px]:flex-none";

/** @param {{ job: ReturnType<typeof import("@/services/orders").mapRepairOrderGroupToJob> }} props */
export function RepairActions({ job }) {
  const { openQuote } = useRepairQuote();
  const quoted = Boolean(job.hasQuoted);
  const full = isRepairQuoteFull(job);

  return (
    <div className="mt-4 flex flex-row gap-3 max-[375px]:flex-col">
      <button type="button" className={outlineBtn} onClick={() => navigate(orderDetailPath(job.id))}>
        查看訂單詳情
      </button>
      {quoted ? (
        <button type="button" className={primaryBtn} onClick={() => navigate(orderDetailPath(job.id))}>
          查看報價
        </button>
      ) : (
        <button
          type="button"
          className={full ? primaryBtn + " pointer-events-none opacity-50" : primaryBtn}
          disabled={full}
          onClick={() => openQuote(job)}
        >
          接單
        </button>
      )}
    </div>
  );
}