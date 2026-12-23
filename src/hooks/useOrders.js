"use client";

import { useState, useSyncExternalStore, useEffect } from "react";
import {
  third_party_accept_online_order,
  third_party_complete_online_order,
  supplier_order_guest_whatsapp,
  retrieve_third_party_my_orders,
  retrieve_third_party_new_orders,
  retrieve_third_party_order_detail,
  retrieve_third_party_order_reports,
  retrieve_third_party_quotes,
  third_party_start_online_order,
  third_party_store_order_report,
} from "@/actions/Authenticate";
import {
  MY_ORDER_TAB_NO,
  formatServiceElapsed,
  mapMyOrder,
  orderDetailToView,
  poolDetailModel,
} from "@/services/orders";
import { openExternalUrl } from "@/library/openExternalUrl";

/**
 * 訂單 store（同 useWallet 寫法）：我的訂單、池卡片、報告、報價都放這裡，
 * 列表 → 詳情 → 地圖／報告／日誌 共用同一份資料。沒有資料就回 error 訊息，不用 mock。
 */

const FRESH_MS = 10_000;
const NOT_FOUND = "找不到這張訂單。";

const emptyTab = () => ({
  ids: [],
  page: 0,
  lastPage: 1,
  loading: false,
  error: "",
  loadedAt: 0,
  loadedServiceKey: null,
});
const initialState = () => ({
  byId: {},
  pool: {},
  tabs: { today: emptyTab(), upcoming: emptyTab(), done: emptyTab() },
  /* 今次開啟期間剛按「完成訂單」完成的訂單：詳情頁即時轉為已完成 */
  completedIds: {},
  counts: null,
  missing: {},
  reports: {},
  details: {},
  quotes: null,
});

let state = initialState();
const listeners = new Set();
const inflight = {};

function setState(patch) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => state;

function useOrdersState() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function patchTab(tab, patch) {
  setState({ tabs: { ...state.tabs, [tab]: { ...state.tabs[tab], ...patch } } });
}

function patchOrder(id, raw) {
  const prev = state.byId[id];
  if (!prev) return;
  setState({ byId: { ...state.byId, [id]: mapMyOrder({ ...prev.raw, ...raw }, prev.tab) } });
}

function once(key, run) {
  if (!inflight[key]) {
    inflight[key] = run().finally(() => {
      inflight[key] = null;
    });
  }
  return inflight[key];
}

/** 登出時清空 */
export function resetOrdersCache() {
  Object.keys(inflight).forEach((key) => {
    inflight[key] = null;
  });
  setState(initialState());
}

/* ── 我的訂單（retrieve_third_party_my_orders） ── */

function myOrdersServiceKey(service) {
  return service != null ? String(service) : "all";
}

/** 已完成 tab 的月份參數：UI 只選 1–12 月；月份大於本月時當作上一年，組成 YYYY-MM。 */
export function doneMonthParam(month) {
  const n = Number(month);
  if (!Number.isInteger(n) || n < 1 || n > 12) return undefined;
  const now = new Date();
  const year = n > now.getMonth() + 1 ? now.getFullYear() - 1 : now.getFullYear();
  return `${year}-${String(n).padStart(2, "0")}`;
}

export function loadMyOrders(tab, { more = false, service, month } = {}) {
  const serviceKey = myOrdersServiceKey(service);
  /* month（YYYY-MM）只用於 tab=3 已完成 */
  const monthKey = tab === "done" && month ? String(month) : "";
  return once(`my:${tab}:${serviceKey}:${monthKey}`, async () => {
    const cur = state.tabs[tab];
    if (more && cur.page >= cur.lastPage) return;
    const page = more ? cur.page + 1 : 1;
    patchTab(tab, { loading: true, error: "" });
    const payload = { tab: MY_ORDER_TAB_NO[tab], page };
    if (service != null) payload.service = service;
    if (monthKey) payload.month = monthKey;
    const res = await retrieve_third_party_my_orders(payload);
    if (res?.status !== true) {
      patchTab(tab, { loading: false, loadedAt: Date.now(), error: res?.message || "載入訂單失敗" });
      return;
    }
    const data = res.data ?? {};
    const rows = (Array.isArray(data.orders) ? data.orders : []).map((o) => mapMyOrder(o, tab));
    const byId = { ...state.byId };
    rows.forEach((row) => {
      byId[row.id] = row;
    });
    const ids = rows.map((row) => row.id);
    const pagination = data.pagination ?? {};
    /* 帶 month 時後台的 counts 也按月份篩選，不覆蓋三個 tab 的角標；還沒有角標時才先用它。 */
    const counts = monthKey && state.counts ? state.counts : (data.counts ?? state.counts);
    setState({
      byId,
      counts,
      tabs: {
        ...state.tabs,
        [tab]: {
          ids: more ? [...cur.ids, ...ids.filter((id) => !cur.ids.includes(id))] : ids,
          page: Number(pagination.current_page) || page,
          lastPage: Number(pagination.last_page) || 1,
          loading: false,
          error: "",
          loadedAt: Date.now(),
          loadedServiceKey: serviceKey,
          loadedMonthKey: monthKey,
        },
      },
    });
  });
}

export function useMyOrders(tab, { service, month } = {}) {
  const serviceKey = myOrdersServiceKey(service);
  const monthKey = tab === "done" && month ? String(month) : "";
  const snap = useOrdersState();
  useEffect(() => {
    const cur = state.tabs[tab];
    const serviceChanged = cur.loadedServiceKey !== serviceKey;
    const monthChanged = tab === "done" && (cur.loadedMonthKey ?? "") !== monthKey;
    const stale = Date.now() - cur.loadedAt > FRESH_MS;
    if (serviceChanged || monthChanged || (!cur.loading && stale)) {
      loadMyOrders(tab, { service: service ?? undefined, month: monthKey || undefined });
    }
  }, [tab, serviceKey, service, monthKey]);
  const current = snap.tabs[tab];
  const apiService = service ?? undefined;
  return {
    orders: current.ids.map((id) => snap.byId[id]).filter((order) => order && order.tab === tab),
    counts: snap.counts,
    loading: current.loading,
    loaded: current.loadedAt > 0,
    error: current.error,
    hasMore: current.page < current.lastPage,
    loadMore: () => loadMyOrders(tab, { more: true, service: apiService, month: monthKey || undefined }),
  };
}

/* ── 找單一張訂單：先看快取，再拉我的訂單三個 tab，再拉訂單池 ── */

export function rememberPoolGroups(groups) {
  const pool = { ...state.pool };
  for (const group of groups ?? []) {
    const id = group.first_order_id ?? group.order_ids?.[0] ?? group.order_group_id;
    if (id != null) pool[String(id)] = group;
  }
  setState({ pool });
}

/** After a live quote, store the submitted fields and invalidate the quotes cache. */
export function markPoolQuoted(orderId, quote) {
  const id = String(orderId ?? "").trim();
  if (!id) return;
  const group = state.pool[id];
  const submitted = quote && typeof quote === "object" ? quote : null;
  const myQuote =
    submitted ??
    (group?.my_quote && typeof group.my_quote === "object" ? group.my_quote : {});
  setState({
    pool: group ? { ...state.pool, [id]: { ...group, my_quote: myQuote } } : state.pool,
    quotes: null,
  });
}

function ensureOrder(id) {
  return once(`find:${id}`, async () => {
    const has = () => state.byId[id] || state.pool[id];
    if (has()) return;
    for (const tab of ["today", "upcoming", "done"]) {
      if (!state.tabs[tab].loadedAt) await loadMyOrders(tab);
      if (has()) return;
    }
    for (const service of [1, 2]) {
      const res = await retrieve_third_party_new_orders({ service, page: 1 });
      if (res?.status === true) rememberPoolGroups(res.data?.order_groups);
      if (has()) return;
    }
    setState({ missing: { ...state.missing, [id]: true } });
  });
}

/**
 * 地圖／報告／日誌頁其中一張：先用 retrieve_third_party_order_detail（單張詳情）；
 * 載入中或失敗時用我的訂單列表快取（useMyOrder）。
 */
export function useMyOrderDetail(orderId) {
  const id = String(orderId ?? "").trim();
  const list = useMyOrder(id);
  const snap = useOrdersState();
  useEffect(() => {
    if (!id || state.details[id]) return;
    once(`detail:${id}`, async () => {
      setState({ details: { ...state.details, [id]: { order: null, loading: true, message: "" } } });
      const res = await retrieve_third_party_order_detail({ order_id: id });
      const ok = res?.status === true && res.data && typeof res.data === "object";
      const view = ok ? orderDetailToView(res.data, state.byId[id]?.raw ?? null) : null;
      setState({
        details: {
          ...state.details,
          [id]: { order: view?.order ?? null, loading: false, message: ok ? "" : res?.message || "" },
        },
      });
    });
  }, [id]);
  const api = id ? snap.details[id] : null;
  if (api?.order) return { order: api.order, loading: false, error: "" };
  if (list.order) return list;
  const waiting = Boolean(id) && (!api || api.loading || list.loading);
  return { order: null, loading: waiting, error: waiting ? "" : api?.message || list.error || NOT_FOUND };
}

/** 我的訂單其中一張（列表快取；找不到時翻我的訂單三個 tab 第 1 頁及訂單池） */
export function useMyOrder(orderId) {
  const id = String(orderId ?? "").trim();
  const snap = useOrdersState();
  useEffect(() => {
    if (id) ensureOrder(id);
  }, [id]);
  const order = id ? snap.byId[id] ?? null : null;
  const missing = !id || (!order && snap.missing[id]);
  return { order, loading: !order && !missing, error: missing ? NOT_FOUND : "" };
}

/** 訂單詳情：先用 retrieve_third_party_order_detail；載入中或失敗時用我的訂單／訂單池列表快取 */
export function useOrderDetail(orderId) {
  const id = String(orderId ?? "").trim();
  const snap = useOrdersState();
  const [detail, setDetail] = useState({ id: "", data: null, done: false, message: "" });
  useEffect(() => {
    if (id) ensureOrder(id);
  }, [id]);
  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    retrieve_third_party_order_detail({ order_id: id }).then((res) => {
      if (cancelled) return;
      const ok = res?.status === true && res.data && typeof res.data === "object";
      setDetail({ id, data: ok ? res.data : null, done: true, message: ok ? "" : res?.message || "" });
    });
    return () => {
      cancelled = true;
    };
  }, [id]);
  const order = id ? snap.byId[id] : null;
  const group = id && !order ? snap.pool[id] : null;
  let data = null;
  if (order) {
    data = { orderId: id, phase: order.status === "done" ? "completed" : "assigned", order };
  } else if (group) {
    const model = poolDetailModel(group);
    const layout = Number(group.service) === 1 ? "repair" : model.card.kind === "boarding" ? "boarding" : "pet";
    data = { orderId: id, phase: "pool", layout, model, group };
  }
  const api = detail.id === id ? detail : null;
  if (api?.data) {
    data = orderDetailToView(api.data, order?.raw ?? group ?? null);
  }
  if (id && snap.completedIds?.[id] && data?.order && data.phase === "assigned") {
    data = { ...data, phase: "completed", order: { ...data.order, status: "done" } };
  }
  const settled = Boolean(api?.done) && (!id || Boolean(snap.missing[id]) || Boolean(data));
  const missing = !id || (!data && settled);
  return { loading: !data && !missing, error: missing ? api?.message || NOT_FOUND : "", data };
}

/* ── 開始服務／報告／完成 ── */

export async function startMyOrder(orderId) {
  const id = String(orderId);
  const res = await third_party_start_online_order({ order_id: id });
  if (res?.status === true) {
    patchOrder(id, {
      started_at: res.data?.started_at ?? new Date().toISOString(),
      end_at: res.data?.end_at ?? null,
      status_name: "進行中",
    });
  }
  return res;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

const MAX_REPORT_VIDEOS = 3;

function safeFileName(file, fallback) {
  const name = String(file?.name ?? "").trim();
  return name || fallback;
}

/**
 * 上傳服務報告：有檔案時走 multipart（`photos[]` 圖片、`videos[]` 影片）；僅留言時走 JSON。
 * @param {{ message?: string; photos?: File[]; videos?: File[]; files?: File[] }} payload — `files` 僅圖片（舊相容）
 */
export async function submitMyOrderReport(orderId, { message = "", photos = [], videos = [], files = [] }) {
  const id = String(orderId);
  const msg = message.trim();
  let imageFiles = photos?.length ? photos : files;
  let videoFiles = videos ?? [];

  if (videoFiles.length > MAX_REPORT_VIDEOS) {
    return { status: false, message: `最多上載 ${MAX_REPORT_VIDEOS} 段影片。` };
  }

  let res;
  if (imageFiles.length > 0 || videoFiles.length > 0) {
    const formData = new FormData();
    formData.append("order_id", id);
    if (msg) formData.append("message", msg);
    for (const file of imageFiles) {
      formData.append("photos[]", file, safeFileName(file, "photo.jpg"));
    }
    for (const file of videoFiles) {
      formData.append("videos[]", file, safeFileName(file, "video.mp4"));
    }
    res = await third_party_store_order_report(formData);
  } else {
    let encoded = [];
    try {
      encoded = await Promise.all(imageFiles.map(fileToDataUrl));
    } catch {
      return { status: false, message: "讀取相片失敗" };
    }
    const body = { order_id: id };
    if (msg) body.message = msg;
    if (encoded.length) body.photos = encoded;
    res = await third_party_store_order_report(body);
  }
  if (res?.status === true && res.data?.report) {
    const cached = state.reports[id];
    if (cached && !cached.loading && !cached.error) {
      /* 已載入過完整列表：直接加上新報告 */
      setState({ reports: { ...state.reports, [id]: { ...cached, list: [...cached.list, res.data.report] } } });
    } else if (cached) {
      /* 尚未成功載入：不留只有新報告的殘缺快取，下次進入時重新向 API 取完整列表 */
      const reports = { ...state.reports };
      delete reports[id];
      setState({ reports });
    }
    patchOrder(id, { report_count: (state.byId[id]?.reportCount ?? 0) + 1 });
  }
  return res;
}

export async function completeMyOrder(orderId) {
  const id = String(orderId);
  const res = await third_party_complete_online_order({ order_id: id });
  if (res?.status === true) {
    setState({ completedIds: { ...state.completedIds, [id]: true } });
    const prev = state.byId[id];
    if (prev) {
      setState({
        byId: {
          ...state.byId,
          [id]: mapMyOrder({ ...prev.raw, status: 4, status_name: "已完成", completed_date: new Date().toISOString().slice(0, 10) }, "done"),
        },
        tabs: { ...state.tabs, done: { ...state.tabs.done, loadedAt: 0 } },
      });
    }
  }
  return res;
}

/* ── 報告列表（retrieve_third_party_order_reports） ── */

export function useOrderReports(orderId) {
  const id = String(orderId ?? "").trim();
  const snap = useOrdersState();
  useEffect(() => {
    if (!id || state.reports[id]) return;
    once(`reports:${id}`, async () => {
      setState({ reports: { ...state.reports, [id]: { list: [], detail: null, loading: true, error: "" } } });
      const res = await retrieve_third_party_order_reports({ order_id: id });
      const list = res?.status === true && Array.isArray(res.data?.reports) ? res.data.reports : [];
      /* v1.9 detail：非逐晚 nightly=false；寄宿／上門過夜 nightly=true、nights[]、log_due、log_order_id */
      const detail = res?.status === true && res.data?.detail && typeof res.data.detail === "object" ? res.data.detail : null;
      const error = res?.status === true ? "" : res?.message || "載入報告失敗";
      setState({ reports: { ...state.reports, [id]: { list, detail, loading: false, error } } });
    });
  }, [id]);
  return snap.reports[id] ?? { list: [], detail: null, loading: Boolean(id), error: "" };
}

/* ── 自己的報價（retrieve_third_party_quotes） ── */

export function useMyQuote(orderId) {
  const id = String(orderId ?? "");
  const snap = useOrdersState();
  useEffect(() => {
    if (state.quotes) return;
    once("quotes", async () => {
      const all = [];
      let page = 1;
      let lastPage = 1;
      do {
        const res = await retrieve_third_party_quotes({ page });
        if (res?.status !== true || !Array.isArray(res.data?.quotes)) break;
        all.push(...res.data.quotes);
        lastPage = Number(res.data?.pagination?.last_page) || page;
        page += 1;
      } while (page <= lastPage);
      setState({ quotes: all });
    });
  }, [snap.quotes]);
  return {
    loading: snap.quotes == null,
    quote: (snap.quotes ?? []).find((q) => String(q.order_id) === id) ?? null,
  };
}

/* ── 寵物接單（third_party_accept_online_order） ── */

export function useAcceptOrder() {
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(null);

  async function accept(orderIds, kind) {
    if (accepting) return;
    setAccepting(true);
    setError("");
    const res = await third_party_accept_online_order({ order_ids: orderIds });
    setAccepting(false);
    if (res?.status !== true) {
      setError(res?.message || "接單失敗");
      return;
    }
    const data = res.data ?? {};
    /* 池內這張單等成功彈窗關閉後才移除（否則詳情頁會即時消失，彈窗看不到） */
    setState({ tabs: { ...state.tabs, today: { ...state.tabs.today, loadedAt: 0 }, upcoming: { ...state.tabs.upcoming, loadedAt: 0 } } });
    const when = [data.service_date, data.service_day, data.service_time].map((v) => String(v ?? "").trim()).filter(Boolean).join(" ");
    setAccepted({
      orderIds,
      notice: "已加入你的日曆，客人已收到通知",
      address: String(data.address ?? "").trim() || String(data.district ?? "").trim(),
      scheduleLabel: kind === "boarding" ? "入住" : "首次服務",
      schedule: when,
    });
  }

  function clearAccepted() {
    if (accepted?.orderIds?.length) {
      const pool = { ...state.pool };
      accepted.orderIds.forEach((id) => delete pool[String(id)]);
      setState({ pool });
    }
    setAccepted(null);
  }

  return { accept, accepting, error, accepted, clearAccepted };
}

/* ── 進行中計時（列表角標「進行中 mm:ss」） ── */

let nowTick = Date.now();
const nowListeners = new Set();
let nowTimer = null;

function subscribeNow(listener) {
  nowListeners.add(listener);
  if (!nowTimer) {
    nowTimer = setInterval(() => {
      nowTick = Date.now();
      nowListeners.forEach((fn) => fn());
    }, 1000);
  }
  return () => {
    nowListeners.delete(listener);
    if (!nowListeners.size) {
      clearInterval(nowTimer);
      nowTimer = null;
    }
  };
}

export function useOrderServiceLive() {
  const now = useSyncExternalStore(subscribeNow, () => nowTick, () => 0);
  const apply = (order) => {
    /* 跟原版一樣：寄宿不顯示計時，保留 API 狀態文字（例如「寄宿中 第2晚」） */
    if (!order || order.kind === "boarding" || order.status !== "in_progress" || order.serviceStartedAtMs == null || !now) return order;
    return { ...order, badge: `進行中 ${formatServiceElapsed(order.serviceStartedAtMs, now)}` };
  };
  return { apply, start: startMyOrder };
}

/* ── 聯絡客人 WhatsApp ── */

function pickUrl(payload) {
  if (!payload || typeof payload !== "object") return null;
  const url =
    payload.whatsapp_url ??
    payload.whatsappUrl ??
    payload.whatsapp_link ??
    payload.whatsappLink ??
    payload.url ??
    payload.link;
  if (typeof url === "string" && url.trim()) return url.trim();
  return null;
}

/** HK mobile → wa.me */
export function whatsappUrlFromPhone(phoneNumber) {
  let digits = String(phoneNumber ?? "").replace(/\D/g, "");
  if (digits.startsWith("852")) digits = digits.slice(3);
  if (digits.length > 8) digits = digits.slice(0, 8);
  if (digits.length !== 8) return null;
  return `https://wa.me/852${digits}`;
}

export async function fetchGuestWhatsAppUrl({ orderId, phoneNumber }) {
  if (!orderId) return whatsappUrlFromPhone(phoneNumber);
  const body = await supplier_order_guest_whatsapp({ order_id: orderId });
  if (body?.status === true) {
    const fromApi = pickUrl(body.data) ?? pickUrl(body);
    if (fromApi) return fromApi;
  }
  return whatsappUrlFromPhone(phoneNumber);
}

export async function openGuestWhatsApp(params) {
  const url = await fetchGuestWhatsAppUrl(params);
  if (!url) return false;
  await openExternalUrl(url);
  return true;
}
