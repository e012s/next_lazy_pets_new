"use client";

import {
  retrieve_third_party_wallet,
  third_party_wallet_top_up,
} from "@/actions/Authenticate";
import { useEffect, useSyncExternalStore } from "react";
import { useSession } from "@/context/SessionContext";

/* ── walletApi ── */

/* ── 6. 儲值金 — endpoints live in actions/Authenticate.jsx; this file only shapes the data ── */

export const WALLET_PAGE_SIZE = 20;

/** 每次維修報價扣除的儲值金（API 未提供，沿用設計稿數值）。 */
export const QUOTE_FEE = 30;

export const WALLET_RECORD_TYPE = {
  TOP_UP: 1,
  HOLD: 2,
  REVIEWED: 3,
  RETURNED: 4,
  ADJUSTMENT: 5,
};

const TYPE_LABELS = {
  1: "增值",
  2: "預留",
  3: "客人已檢閱",
  4: "退回",
  5: "後台調整",
};

/** API sends money as strings (`"0.00"`); tolerate numbers and `1,234.50`. */
function toNumber(value) {
  if (value === null || value === undefined || value === "") return 0;
  const n = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

function hasValue(value) {
  return value !== null && value !== undefined && value !== "";
}

function fieldDelta(row, before, after) {
  if (!hasValue(row?.[before]) || !hasValue(row?.[after])) return null;
  return toNumber(row[after]) - toNumber(row[before]);
}

/**
 * How a record moves money:
 * - `hold`: 預留 — hold goes up, balance unchanged (type 2).
 * - `release`: hold goes down with no balance change (e.g. 退回 of a quote).
 * - `balance`: real balance change (增值, 客人已檢閱, 後台調整, …).
 */
function recordMovement(row, type) {
  const balanceDelta = fieldDelta(row, "balance_before", "balance_after");
  const holdDelta = fieldDelta(row, "hold_before", "hold_after");
  const amount = toNumber(row?.amount);
  const noBalanceChange = balanceDelta === null || balanceDelta === 0;

  if (
    type === WALLET_RECORD_TYPE.HOLD ||
    (balanceDelta === 0 && holdDelta > 0)
  ) {
    return {
      kind: "hold",
      delta: -Math.abs(holdDelta || amount),
      balanceDelta: 0,
      holdAmount: Math.abs(holdDelta || amount),
    };
  }
  if (
    (balanceDelta === 0 && holdDelta < 0) ||
    (type === WALLET_RECORD_TYPE.RETURNED && noBalanceChange)
  ) {
    return {
      kind: "release",
      delta: Math.abs(holdDelta || amount),
      balanceDelta: 0,
      holdAmount: 0,
    };
  }
  if (balanceDelta !== null && balanceDelta !== 0) {
    return {
      kind: "balance",
      delta: balanceDelta,
      balanceDelta,
      holdAmount: 0,
    };
  }
  /* No before/after fields: sign by type (客人已檢閱 deducts, others add). */
  const signed =
    type === WALLET_RECORD_TYPE.REVIEWED ? -Math.abs(amount) : amount;
  return {
    kind: "balance",
    delta: signed,
    balanceDelta: signed,
    holdAmount: 0,
  };
}

function normalizeRecord(row) {
  const type = toNumber(row?.type);
  const movement = recordMovement(row, type);
  return {
    id: String(row?.id ?? ""),
    type,
    typeLabel: String(row?.type_label ?? "").trim() || TYPE_LABELS[type] || "",
    amount: toNumber(row?.amount),
    /** Signed effect on 可用餘額 (shown amount for non-hold rows). */
    delta: movement.delta,
    /** Effect on 結餘 only — used for month totals (holds / releases count 0). */
    balanceDelta: movement.balanceDelta,
    movement: movement.kind,
    holdAmount: movement.holdAmount,
    orderId: hasValue(row?.order_id) ? String(row.order_id) : "",
    trxno: hasValue(row?.trxno) ? String(row.trxno) : "",
    remarks: String(row?.remarks ?? "").trim(),
    createdAt: String(row?.created_at ?? ""),
    /* 關聯訂單的服務圖標 URL，沒有（例如增值）時為 null */
    serviceIcon: typeof row?.service_icon === "string" && row.service_icon.trim() ? row.service_icon.trim() : null,
  };
}

function normalizeWallet(data) {
  const options = Array.isArray(data?.top_up_options)
    ? data.top_up_options
    : [];
  return {
    available: toNumber(data?.available),
    hold: toNumber(data?.hold),
    balance: toNumber(data?.balance),
    topUpOptions: options.map(toNumber).filter((n) => n > 0),
    records: Array.isArray(data?.records)
      ? data.records.map(normalizeRecord)
      : [],
    currentPage: toNumber(data?.current_page) || 1,
    lastPage: toNumber(data?.last_page) || 1,
    total: toNumber(data?.total),
    clientToken:
      typeof data?.client_token === "string" ? data.client_token : null,
    /* v1.12 cards[]：已保存的信用卡（id、card_type、last_4、expiration_month/year、card_status） */
    cards: Array.isArray(data?.cards) ? data.cards : [],
    /* 收入頁顯示開關：show_income（收入 tab）、show_wallet（儲值金 tab）；沒有回傳時為 undefined */
    showIncome: typeof data?.show_income === "boolean" ? data.show_income : undefined,
    showWallet: typeof data?.show_wallet === "boolean" ? data.show_wallet : undefined,
  };
}

export async function retrieveThirdPartyWallet({
  page = 1,
  perPage = WALLET_PAGE_SIZE,
  withClientToken = false,
} = {}) {
  const body = { page, per_page: perPage };
  if (withClientToken) body.with_client_token = 1;
  const res = await retrieve_third_party_wallet(body);
  if (res?.status !== true)
    return { ok: false, message: res?.message || "載入儲值金失敗" };
  return { ok: true, data: normalizeWallet(res.data) };
}

export async function thirdPartyWalletTopUp({
  amount,
  paymentMethodNonce,
  braintreePaymentId,
  promoCode,
}) {
  const body = { amount };
  /* 已保存的信用卡用 braintree_payment_id（不需要 nonce） */
  if (braintreePaymentId) body.braintree_payment_id = braintreePaymentId;
  else if (paymentMethodNonce) body.payment_method_nonce = paymentMethodNonce;
  if (promoCode) body.promo_code = promoCode;
  const res = await third_party_wallet_top_up(body);
  if (res?.status !== true)
    return { ok: false, message: res?.message || "增值失敗" };
  const data = res.data ?? {};
  return {
    ok: true,
    data: {
      trxno: String(data.trxno ?? ""),
      amount: toNumber(data.amount ?? amount),
      available: toNumber(data.available),
      hold: toNumber(data.hold),
      balance: toNumber(data.balance),
    },
  };
}

/* ── Display helpers ── */

/** Wallet amounts keep the API's cents, e.g. `"0.00"` → `$0.00`, `-30` → `-$30.00`. */
export function walletMoney(value) {
  const n = toNumber(value);
  const sign = n < 0 ? "-" : "";
  const [whole, cents] = Math.abs(n).toFixed(2).split(".");
  return `${sign}$${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${cents}`;
}

export function walletQuoteEstimate(available, fee = QUOTE_FEE) {
  if (!fee) return 0;
  return Math.max(0, Math.floor(available / fee));
}

export function topUpCaption(amount) {
  return `約報價${walletQuoteEstimate(amount)}次`;
}

/** Local date parts from API dates (`2026-11-11 14:20:00`, `2026-11-11`, ISO, or a Date). */
export function dateParts(value) {
  if (value === null || value === undefined || value === "") return null;
  const match = String(value).match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/,
  );
  if (match && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(String(value))) {
    return {
      y: match[1],
      m: match[2],
      d: match[3],
      h: match[4] ?? "00",
      min: match[5] ?? "00",
    };
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const pad = (n) => String(n).padStart(2, "0");
  return {
    y: String(date.getFullYear()),
    m: pad(date.getMonth() + 1),
    d: pad(date.getDate()),
    h: pad(date.getHours()),
    min: pad(date.getMinutes()),
  };
}

/** e.g. `10/12 14:20` */
export function formatRecordTimestamp(createdAt) {
  const p = dateParts(createdAt);
  return p ? `${p.m}/${p.d} ${p.h}:${p.min}` : "";
}

/** e.g. `2026/11/11 14:20` */
export function formatReceiptTime(date) {
  const p = dateParts(date);
  return p ? `${p.y}/${p.m}/${p.d} ${p.h}:${p.min}` : "";
}

/** Sortable key `YYYYMMDDHHmm` ("" when unparseable). */
export function dateSortKey(value) {
  const p = dateParts(value);
  return p ? `${p.y}${p.m}${p.d}${p.h}${p.min}` : "";
}

export function walletMonthLabel(records) {
  const p = dateParts(records?.[0]?.createdAt);
  return p ? `${Number(p.m)}月` : "";
}

export function isCreditRecord(row) {
  return (
    row.type === WALLET_RECORD_TYPE.TOP_UP ||
    row.type === WALLET_RECORD_TYPE.ADJUSTMENT
  );
}

export function walletRecordIconKey(row) {
  if (row.type === WALLET_RECORD_TYPE.TOP_UP) return "order-topup";
  if (row.type === WALLET_RECORD_TYPE.ADJUSTMENT) return "reward";
  return "repair-ac";
}

/** Amount cell: `預留 $30.00` (hold), `+$300.00` (credit) or `-$30.00` (debit). */
export function walletRecordAmount(row) {
  if (row.movement === "hold")
    return { label: `預留 ${walletMoney(row.holdAmount)}`, tone: "hold" };
  if (row.delta > 0)
    return { label: `+${walletMoney(row.delta)}`, tone: "credit" };
  return { label: walletMoney(row.delta), tone: "debit" };
}

export function walletRecordTitle(row) {
  return [row.typeLabel, row.remarks].filter(Boolean).join(" • ");
}

function orderRef(row) {
  return row.orderId ? `#${row.orderId}` : "";
}

/** /balance row title (design: `報價費 • 冷氣清洗 • #RP31215`). */
export function walletRecordPrimaryLine(row) {
  return [row.typeLabel, row.remarks, orderRef(row)]
    .filter(Boolean)
    .join(" • ");
}

/** Row timestamp, e.g. `10/12 14:20`. */
export function walletRecordStamp(row) {
  return formatRecordTimestamp(row.createdAt);
}

/** 收入 > 儲值金「最近使用」meta (design: `#RP31215 • 10/12 14:20`). */
export function walletRecentMeta(row) {
  return [orderRef(row), walletRecordStamp(row)].filter(Boolean).join(" • ");
}

/** Record date like the 收入 tab design, e.g. `10月26日`. */
export function walletRecordDay(row) {
  const p = dateParts(row.createdAt);
  return p ? `${Number(p.m)}月${Number(p.d)}日` : "";
}

/** 收入 tab row meta (design: `10月26日 • 訂單 $200`) → `11月26日 • #RP5001`. */
export function walletRecordDayMeta(row) {
  return [walletRecordDay(row), orderRef(row)].filter(Boolean).join(" • ");
}

/**
 * 收入 tab figures from wallet records (loaded pages only). `now` = fetch time, keeps render pure.
 * - reviewedCount: 客人已檢閱 records this month (completed quotes).
 * - yearCredit: money added to the balance this year (增值、後台調整).
 */
export function walletPeriodStats(records, now) {
  const at = dateParts(new Date(now || 0));
  const month = at ? `${at.y}${at.m}` : "";
  const year = at ? at.y : "";
  let reviewedCount = 0;
  let yearCredit = 0;
  for (const row of records) {
    const key = dateSortKey(row.createdAt);
    if (row.type === WALLET_RECORD_TYPE.REVIEWED && key.startsWith(month))
      reviewedCount += 1;
    if (row.balanceDelta > 0 && key.startsWith(year))
      yearCredit += row.balanceDelta;
  }
  return { reviewedCount, yearCredit };
}

/* ── useWallet ── */

/** Re-use a wallet fetched within this window instead of calling the API again. */
const FRESH_MS = 10_000;

const EMPTY = {
  data: null,
  loading: false,
  error: "",
  fetchedAt: 0,
  moreLoading: false,
  moreError: "",
};

let state = EMPTY;
let inflight = null;
let moreInflight = null;
let generation = 0;
const listeners = new Set();

function setState(patch) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => state;
const getServerSnapshot = () => EMPTY;

/**
 * Loads wallet summary + first page of records. Shares the in-flight request;
 * `force` starts a fresh request (older in-flight results are ignored).
 */
export function loadWallet({ force = false } = {}) {
  if (!force) {
    if (inflight) return inflight;
    if (state.data && Date.now() - state.fetchedAt < FRESH_MS)
      return Promise.resolve(state.data);
  }
  const current = ++generation;
  moreInflight = null;
  setState({ loading: true, error: "", moreLoading: false, moreError: "" });
  const request = retrieveThirdPartyWallet({ page: 1 }).then((res) => {
    if (current !== generation) return state.data;
    if (res.ok) {
      const data = { ...res.data };
      delete data.clientToken;
      setState({ data, loading: false, error: "", fetchedAt: Date.now() });
      return data;
    }
    setState({ loading: false, error: res.message });
    return state.data;
  });
  inflight = request;
  request.finally(() => {
    if (inflight === request) inflight = null;
  });
  return request;
}

/** Next page of records (flat `current_page` / `last_page`), appended to the shared list. */
export function loadMoreWallet() {
  const data = state.data;
  if (moreInflight) return moreInflight;
  if (!data || data.currentPage >= data.lastPage) return Promise.resolve();
  const current = generation;
  setState({ moreLoading: true, moreError: "" });
  const request = retrieveThirdPartyWallet({ page: data.currentPage + 1 }).then(
    (res) => {
      if (current !== generation || !state.data) return;
      if (!res.ok) {
        setState({ moreLoading: false, moreError: res.message });
        return;
      }
      const seen = new Set(state.data.records.map((row) => row.id));
      setState({
        moreLoading: false,
        data: {
          ...state.data,
          records: [
            ...state.data.records,
            ...res.data.records.filter((row) => !seen.has(row.id)),
          ],
          currentPage: res.data.currentPage,
          lastPage: res.data.lastPage,
          total: res.data.total,
        },
      });
    },
  );
  moreInflight = request;
  request.finally(() => {
    if (moreInflight === request) moreInflight = null;
  });
  return request;
}

/** Update the numbers shown everywhere (e.g. from a top-up or client-token response). */
export function applyWalletNumbers({ available, hold, balance, topUpOptions }) {
  if (!state.data) return;
  setState({
    data: {
      ...state.data,
      available,
      hold,
      balance,
      ...(topUpOptions?.length ? { topUpOptions } : null),
    },
  });
}

export function resetWalletCache() {
  generation += 1;
  inflight = null;
  moreInflight = null;
  setState(EMPTY);
}

/** Wallet state shared by every screen; fetches once the user is signed in. */
export function useWallet({ auto = true } = {}) {
  const session = useSession();
  const authenticated = session?.authenticated === true;
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  useEffect(() => {
    if (auto && authenticated) loadWallet();
  }, [auto, authenticated]);

  return snapshot;
}
