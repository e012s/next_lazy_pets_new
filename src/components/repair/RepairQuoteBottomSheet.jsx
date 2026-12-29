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
import ConfirmDialog from "@/components/ConfirmDialog";
import { QuoteDrawer } from "./quoteSheet/QuoteDrawer";
import { QuoteFormPanel } from "./quoteSheet/QuoteFormPanel";
import { QuoteSuccessPanel } from "./quoteSheet/QuoteSuccessPanel";
import { useThirdPartyGlobal } from "@/context/ThirdPartyGlobalContext";

const initialForm = () => ({
  mode: 1,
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

/** third_party_global 未載入時的後備選項（同 v1.12 文件） */
const DEFAULT_PRICE_TYPES = [
  { value: 1, name: "固定價" },
  { value: 2, name: "價錢範圍" },
  { value: 3, name: "需要上門檢查後再報價" },
];

function quoteBody(orderId, { mode, price, low, high, when, visitDate, visitStart, visitEnd, note }) {
  const body = { order_id: orderId, price_type: mode };
  if (mode === 1) {
    body.price = parseAmountInput(price);
  } else if (mode === 2) {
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
  const { global } = useThirdPartyGlobal();
  const priceTypes =
    Array.isArray(global?.price_type_options) && global.price_type_options.length
      ? global.price_type_options
      : DEFAULT_PRICE_TYPES;
  const { open, quoteJob, closeQuote, demoLowBalance, setDemoLowBalance } = useRepairQuote();
  const [form, setForm] = useState(initialForm);
  const [sheet, setSheet] = useState(initialSheet);
  const formScrollRef = useRef(null);
  /** 價錢／留言輸入框的最新值（不觸發 re-render，提交時才讀取） */
  const draftRef = useRef({});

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
  const [confirmOpen, setConfirmOpen] = useState(false);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) setForm(initialForm());
    setSheet(initialSheet());
    setConfirmOpen(false);
  }

  useEffect(() => {
    if (!open) {
      setDemoLowBalance(false);
      return;
    }
    loadWallet();
  }, [open, setDemoLowBalance]);

  useEffect(() => {
    // 關閉後清掉，下次打開時欄位不會還原上次輸入
    if (!open) draftRef.current = {};
  }, [open]);

  useEffect(() => {
    if (!error || !open) return;
    const el = formScrollRef.current;
    if (!el) return;
    requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }));
  }, [error, open]);

  async function submit(confirmed = false) {
    if (submitting) return;
    const { mode, when, visitDate, visitStart, visitEnd } = form;
    const draft = draftRef.current;
    const price = draft.price ?? form.price;
    const low = draft.low ?? form.low;
    const high = draft.high ?? form.high;
    const note = draft.note ?? form.note;
    const typed = { ...form, price, low, high, note };
    const amount = mode === 1 ? parseAmountInput(price) : parseAmountInput(high);
    if (mode !== 3 && (!Number.isFinite(amount) || amount <= 0)) {
      patchSheet({ error: "請填一個大於 0 的報價。" });
      return;
    }
    if (mode === 2 && parseAmountInput(low) > parseAmountInput(high)) {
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
    if (confirmed !== true) {
      setConfirmOpen(true);
      return;
    }
    if (quoteJob) {
      patchSheet({ error: "", submitting: true });
      let res;
      try {
        res = await third_party_submit_quote(quoteBody(quoteJob.firstOrderId, typed));
      } catch {
        res = null;
      }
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
      const submitted = quoteBody(quoteJob.firstOrderId, typed);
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
        priceTypeName: priceTypes.find((item) => Number(item.value) === mode)?.name,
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
        dismissible={!lowBalanceOpen && !confirmOpen}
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
            priceTypes={priceTypes}
            draftRef={draftRef}
            onSubmit={submit}
          />
        )}
        <ConfirmDialog
          open={open && confirmOpen}
          title="確定提交報價？"
          description={
            job.quoteFee > 0
              ? "提交後會從儲值金扣除報價費 $" + job.quoteFee + "（客人檢閱報價後先扣）。"
              : "提交後將送出報價給客人。"
          }
          confirmLabel="確定提交"
          busy={submitting}
          busyLabel="提交中…"
          onCancel={() => setConfirmOpen(false)}
          onConfirm={async () => {
            await submit(true);
            setConfirmOpen(false);
          }}
        />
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
