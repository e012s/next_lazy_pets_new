"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { repairJob } from "@/services/mock/repair";
import { applyWalletNumbers, loadWallet, useWallet } from "@/hooks/useWallet";
import { markPoolQuoted } from "@/hooks/useOrders";
import useAuthenticate from "@/actions/Authenticate";
import { formatVisitSchedule, parseAmountInput } from "@/services/functionService";
import { bumpEndTime } from "@/components/repair/TimeScrollWheels";
import { useRepairQuote } from "./RepairQuoteProvider";
import { LowBalanceSheet } from "./quoteSheet/LowBalanceSheet";
import { QuoteDrawer } from "./quoteSheet/QuoteDrawer";
import { QuoteFormPanel } from "./quoteSheet/QuoteFormPanel";
import { QuoteSuccessPanel } from "./quoteSheet/QuoteSuccessPanel";

const initialForm = () => ({
  mode: "fixed",
  price: "0",
  low: "0",
  high: "0",
  when: "guest",
  visitDate: "",
  visitStart: "10:00",
  visitEnd: "12:00",
  note: "",
});

const initialSheet = () => ({
  lowBalanceOpen: false,
  sent: false,
  submittedQuote: null,
  submitting: false,
  error: "",
});

/** Fired after a live quote so the find list can flip that card to 已報價. */
export const QUOTE_SUBMITTED_EVENT = "repair-quote-submitted";

function quoteBody(orderId, { mode, price, low, high, when, visitDate, visitStart, visitEnd, note }) {
  const body = { order_id: orderId };
  if (mode === "fixed") {
    body.price_type = 1;
    body.price = parseAmountInput(price);
  } else {
    body.price_type = 2;
    body.price_min = parseAmountInput(low);
    body.price_max = parseAmountInput(high);
  }
  if (when === "guest") {
    body.visit_time_type = 1;
  } else {
    body.visit_time_type = 2;
    body.visit_date = visitDate.replaceAll("/", "-");
    body.visit_time_from = visitStart;
    body.visit_time_to = visitEnd;
  }
  if (note.trim()) body.message = note.trim();
  return body;
}

export function RepairQuoteBottomSheet() {
  const router = useRouter();
  const { third_party_submit_quote } = useAuthenticate();
  const { open, quoteJob, closeQuote, demoLowBalance, setDemoLowBalance } = useRepairQuote();
  const [form, setForm] = useState(initialForm);
  const [sheet, setSheet] = useState(initialSheet);
  const formScrollRef = useRef(null);

  /* Live pool job keeps the mock's static copy (includes / notice) where the API has none. */
  const job = quoteJob
    ? {
        includes: repairJob.includes,
        quoteSubmittedNotice: repairJob.quoteSubmittedNotice,
        ...quoteJob,
      }
    : repairJob;
  /* Mounted app-wide: only fetch the wallet when the sheet opens (see effect below). */
  const { data: walletData } = useWallet({ auto: false });
  /** 維修報價前檢查「可用餘額」(available = balance − hold)。 */
  const balance = demoLowBalance ? 10 : walletData?.available ?? 0;
  const { lowBalanceOpen, sent, submittedQuote, submitting, error } = sheet;

  const patchForm = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const patchSheet = (patch) => setSheet((prev) => ({ ...prev, ...patch }));

  /* Reset the form whenever the sheet opens / closes (adjusted during render, not in an effect). */
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) setForm(initialForm());
    setSheet(initialSheet());
  }

  useEffect(() => {
    if (!open) {
      setDemoLowBalance(false);
      return;
    }
    loadWallet();
  }, [open, setDemoLowBalance]);

  useEffect(() => {
    if (!error || !open) return;
    const el = formScrollRef.current;
    if (!el) return;
    requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }));
  }, [error, open]);

  async function submit() {
    if (submitting) return;
    const { mode, price, low, high, when, visitDate, visitStart, visitEnd, note } = form;
    const amount = mode === "fixed" ? parseAmountInput(price) : parseAmountInput(high);
    if (!Number.isFinite(amount) || amount <= 0) {
      patchSheet({ error: "請填一個大於 0 的報價。" });
      return;
    }
    if (mode === "range" && parseAmountInput(low) > parseAmountInput(high)) {
      patchSheet({ error: "價錢範圍的下限不能高過上限。" });
      return;
    }
    if (when === "other") {
      if (!/^\d{4}\/\d{2}\/\d{2}$/.test(visitDate)) {
        patchSheet({ error: "請選擇建議上門日期。" });
        return;
      }
      if (visitStart >= visitEnd) {
        patchSheet({ error: "結束時間須晚於開始時間。" });
        return;
      }
    }
    if (balance < job.quoteFee) {
      patchSheet({ error: "", lowBalanceOpen: true });
      return;
    }
    if (quoteJob) {
      patchSheet({ error: "", submitting: true });
      const res = await third_party_submit_quote(quoteBody(quoteJob.firstOrderId, form));
      if (res?.status !== true) {
        const message = res?.message || "提交報價失敗";
        patchSheet(
          /儲值金不足/.test(message)
            ? { submitting: false, error: "", lowBalanceOpen: true }
            : { submitting: false, error: message },
        );
        return;
      }
      const available = Number(res.data?.available);
      const hold = Number(res.data?.hold);
      if (Number.isFinite(available) && Number.isFinite(hold)) {
        applyWalletNumbers({ available, hold, balance: available + hold });
      }
      const submitted = quoteBody(quoteJob.firstOrderId, form);
      if (res.data?.quote_id != null) submitted.quote_id = res.data.quote_id;
      markPoolQuoted(quoteJob.id, submitted);
      window.dispatchEvent(
        new CustomEvent(QUOTE_SUBMITTED_EVENT, {
          detail: { id: quoteJob.id, quoteId: res.data?.quote_id ?? null },
        }),
      );
    }
    patchSheet({
      error: "",
      submitting: false,
      submittedQuote: {
        mode,
        fixedPrice: price,
        low,
        high,
        schedule:
          when === "guest" ? job.schedule : formatVisitSchedule(visitDate, visitStart, visitEnd),
        scheduleCaption: when === "guest" ? "跟客人指定時間" : "建議上門時間",
        note: note.trim(),
      },
      sent: true,
    });
  }

  function goFindTasks() {
    closeQuote();
    router.push("/find");
  }

  function handleQuoteOpenChange(isOpen) {
    if (isOpen || lowBalanceOpen) return;
    sent ? goFindTasks() : closeQuote();
  }

  return (
    <>
      <QuoteDrawer
        open={open}
        layer="quote"
        dismissible={!lowBalanceOpen}
        labelledBy={sent ? "repair-quote-submitted-title" : "repair-quote-title"}
        title={sent ? undefined : "提供報價"}
        closeLabel={sent ? "關閉並返回尋找任務" : "關閉"}
        onClose={sent ? goFindTasks : closeQuote}
        onOpenChange={handleQuoteOpenChange}
      >
        {sent ? (
          <QuoteSuccessPanel job={job} submittedQuote={submittedQuote} onDone={goFindTasks} />
        ) : (
          <QuoteFormPanel
            job={job}
            balance={balance}
            form={form}
            error={error}
            formScrollRef={formScrollRef}
            onPatch={patchForm}
            onVisitStartChange={(visitStart) =>
              patchForm({ visitStart, visitEnd: bumpEndTime(visitStart, form.visitEnd) })
            }
            onSubmit={submit}
          />
        )}
      </QuoteDrawer>

      <LowBalanceSheet
        open={open && lowBalanceOpen}
        quoteFee={job.quoteFee}
        balance={balance}
        onOpenChange={(isOpen) => !isOpen && patchSheet({ lowBalanceOpen: false })}
        onClose={() => patchSheet({ lowBalanceOpen: false })}
        onTopUp={() => {
          patchSheet({ lowBalanceOpen: false });
          closeQuote();
          router.push("/balance");
        }}
        onQuoteLater={() => {
          patchSheet({ lowBalanceOpen: false });
          closeQuote();
        }}
      />
    </>
  );
}
