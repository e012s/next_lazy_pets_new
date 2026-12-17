"use client";


import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { iconSrc } from "@/icons/sources";
import { navigate } from "@/library/navigation";
import { money, orderDetailPath } from "@/services/functionService";
import { ServiceIcon } from "@/components/orders/ServiceIcon";
import { useSession } from "@/context/SessionContext";
import { RegisteredData } from "@/components/RegisteredData";
import { ShellNotice } from "@/components/ShellNotice";
import { completedCardClass } from "@/components/orders/CompletedDetailSections";
import { retrieve_third_party_income } from "@/actions/Authenticate";
import {
  incomeSummary,
  INCOME_TABS,
  HISTORY_FILTERS,
  normalizeHistoryFilter,
} from "@/services/mock/income";
import {
  isCreditRecord,
  QUOTE_FEE,
  walletMonthLabel,
  walletQuoteEstimate,
  walletRecentMeta,
  walletRecordStamp,
  walletRecordTitle,
  walletMoney,
  dateSortKey,
  dateParts,
  loadMoreWallet,
  loadWallet,
  useWallet,
} from "@/hooks/useWallet";
import { WalletEmpty, WalletError, WalletLoading, WalletRecordAmount } from "@/pages/wallet/WalletStatus";


/**
 * 師傅申請了哪些服務：個人資料 `services[]`（service 1 維修安裝、2 寵物服務；只要有紀錄就算已申請，
 * 不論申請中／啟用），沒有 `services` 時退回 `skill`（已啟用服務 id）。個人資料未載入時當作兩種都有。
 */
function useAppliedServices() {
  const session = useSession();
  const profile = session?.profile;
  if (!profile) return { known: false, pet: true, repair: true, petStatus: 2, repairStatus: 2 };
  const rows = Array.isArray(profile.services) ? profile.services : null;
  const ids = rows
    ? rows.map((row) => Number(row?.service))
    : Array.isArray(profile.skill)
      ? profile.skill.map(Number)
      : [];
  const statusOf = (id) => {
    if (!rows) return ids.includes(id) ? 2 : null; /* 只有 skill（已啟用服務）時當作啟用 */
    const row = rows.find((entry) => Number(entry?.service) === id);
    if (!row) return null;
    const status = Number(row.status);
    return Number.isFinite(status) ? status : 1;
  };
  return {
    known: true,
    pet: ids.includes(2),
    repair: ids.includes(1),
    petStatus: statusOf(2),
    repairStatus: statusOf(1),
  };
}

/** 服務狀態 1 申請中、2 啟用、3 停用：不是啟用時顯示的提示；啟用回空字串。個人資料未載入時不提示。 */
function serviceStatusMessage(services, status) {
  if (!services.known || status === 2) return "";
  return status === 3 ? "此服務已停用" : "服務審批中，審批通過後即可查看";
}

function ServiceStatusNotice({ text }) {
  return (
    <p className={`${completedCardClass} px-4 py-10 text-center text-sm text-[#797979]`}>{text}</p>
  );
}

/**
 * 收入頁可見範圍：優先用 retrieve_third_party_wallet 的 show_income／show_wallet；
 * 沒有回傳（未載入或舊後台）時沿用 services[]。flag 說顯示但 services[] 沒有該服務時，狀態當作啟用。
 */
function useIncomeVisibility() {
  const applied = useAppliedServices();
  const wallet = useWallet();
  const flags = wallet.data ?? {};
  const pet = typeof flags.showIncome === "boolean" ? flags.showIncome : applied.pet;
  const repair = typeof flags.showWallet === "boolean" ? flags.showWallet : applied.repair;
  return {
    ...applied,
    pet,
    repair,
    petStatus: applied.petStatus == null && pet ? 2 : applied.petStatus,
    repairStatus: applied.repairStatus == null && repair ? 2 : applied.repairStatus,
  };
}

function visibleIncomeTabs(services) {
  return INCOME_TABS.filter(
    (item) => item.id === "history" || (item.id === "income" ? services.pet : services.repair),
  );
}

function visibleHistoryFilters(services) {
  return HISTORY_FILTERS.filter(
    (item) => item.id === "all" || (item.id === "income" ? services.pet : services.repair),
  );
}

/** 目前 tab 對這個師傅不可用時，改去可用的 tab（優先另一個頂部 tab，否則過去紀錄）。 */
function fallbackTab(tab, services) {
  if (tab === "income" && !services.pet) return services.repair ? "wallet" : "history";
  if (tab === "wallet" && !services.repair) return services.pet ? "income" : "history";
  return tab;
}

function incomeTabFromPath(pathname) {
  const segment = pathname.split("/").filter(Boolean).at(-1);
  if (segment === "wallet") return "wallet";
  if (segment === "history") return "history";
  return "income";
}

function incomeTabPath(tab, filter) {
  if (tab === "wallet") return "/income/wallet";
  if (tab === "history") {
    const resolved = normalizeHistoryFilter(filter);
    if (resolved === "all") return "/income/history";
    const params = new URLSearchParams();
    params.set("filter", resolved);
    return `/income/history?${params.toString()}`;
  }
  return "/income";
}

function TextLink({ children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mx-auto flex items-center justify-center gap-0.5 pt-1 text-[14px] font-bold text-[#0091b2]"
    >
      {children}
      <i className="f7-icons size-3 ml-0.5 shrink-0 !font-bold text-current" aria-hidden>
        chevron_right
      </i>
    </button>
  );
}

function WalletRowIcon({ row }) {
  if (isCreditRecord(row)) {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#ccf5ff]">
        <img src={iconSrc["plus"]} alt="" aria-hidden className="size-4 object-contain" />
      </span>
    );
  }
  return (
    <img
      src={iconSrc["repair-ac"]}
      alt=""
      aria-hidden
      className="size-10 shrink-0 object-contain"
    />
  );
}

function HistoryRowIcon({ icon }) {
  if (icon === "doc") {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f4f6f7]">
        <img src={iconSrc["income-doc"]} alt="" aria-hidden className="size-5 object-contain" />
      </span>
    );
  }
  if (icon === "topup") {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#ccf5ff]">
        <img src={iconSrc["plus"]} alt="" aria-hidden className="size-4 object-contain" />
      </span>
    );
  }
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#ccf5ff]">
      <img
        src="/icons/bottom-menu/income_blue.svg"
        alt=""
        aria-hidden
        className="size-5 object-contain"
      />
    </span>
  );
}

/** 收入 tab 頂部匯總：retrieve_third_party_income（預設當月）。 */
function useIncomeSummary(enabled = true) {
  const [state, setState] = useState({ income: null, loading: true, error: "", tick: 0 });
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    retrieve_third_party_income().then((res) => {
      if (cancelled) return;
      if (res?.status === true && res.data) setState((prev) => ({ ...prev, income: res.data, loading: false, error: "" }));
      else setState((prev) => ({ ...prev, loading: false, error: res?.message || "載入收入失敗" }));
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, state.tick]);
  const reload = () => setState((prev) => ({ ...prev, loading: true, error: "", tick: prev.tick + 1 }));
  return { ...state, reload };
}

/** 收入 tab 明細圖標：API 沒有 service_icon 時，按項目名稱用原本的本地寵物圖標。 */
function incomeOrderIconFallback(order) {
  const text = [order?.group_title, order?.item, order?.service_name].map((v) => String(v ?? "")).join(" ");
  if (/寄養|寄宿/.test(text)) return iconSrc["pet-boarding"];
  if (/美容/.test(text)) return iconSrc["pet-groom"];
  return iconSrc["pet-walk"];
}

/** 明細標題：項目 + 寵物名，例如「散步 60分 • 多多」。 */
function incomeDetailTitle(order) {
  const item = String(order?.item ?? "").trim();
  const base = item && item !== "-" ? item : String(order?.group_title ?? order?.service_name ?? "").trim();
  const pet = String(order?.pet_name ?? "").trim();
  return [base, pet && !base.includes(pet) ? pet : ""].filter(Boolean).join(" • ") || "收入";
}

/** 明細日期：「10月26日」；有結束日期（寄宿）時「10月1–5日」或跨月「10月30日–11月2日」。 */
function incomeDetailDay(order) {
  const start = dateParts(order?.service_date);
  if (!start) return "";
  const end = dateParts(order?.end_date ?? order?.service_date_end ?? order?.end_at);
  const from = `${Number(start.m)}月${Number(start.d)}日`;
  if (!end || `${end.y}${end.m}${end.d}` === `${start.y}${start.m}${start.d}`) return from;
  if (end.y === start.y && end.m === start.m) return `${Number(start.m)}月${Number(start.d)}–${Number(end.d)}日`;
  return `${from}–${Number(end.m)}月${Number(end.d)}日`;
}

function IncomeDetailRow({ order }) {
  const pending = order?.status === "pending";
  const amount = toNumber(order?.income);
  const fees = order?.fees ?? order?.order_amount;
  const day = incomeDetailDay(order);
  return (
    <button
      type="button"
      onClick={() => navigate(orderDetailPath(order?.order_id, { back: "/income" }))}
      className="flex w-full items-center gap-3 py-3 text-left"
    >
      <ServiceIcon
        src={order?.service_icon}
        fallback={incomeOrderIconFallback(order)}
        className="size-12 shrink-0 object-contain"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-[#4d5257] text-wrap break-words">
          {incomeDetailTitle(order)}
        </span>
        <span className="mt-0.5 block text-[12px] text-[#797979]">
          {[day, fees != null && fees !== "" ? `訂單 ${money(toNumber(fees))}` : ""].filter(Boolean).join(" • ")}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end text-right">
        <span className={`text-sm font-bold ${pending ? "text-[#797979]" : "text-[#0091b2]"}`}>
          {pending ? money(amount) : `+${money(amount)}`}
        </span>
        <span
          className={
            pending
              ? "mt-1 inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full bg-[#ffdcdb] px-[10px] text-[12px] font-medium leading-[17px] tracking-[0.3px] text-[#d95959]"
              : "mt-1 inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full border border-[#c6ccd2] bg-white px-[10px] text-[12px] font-medium leading-[17px] tracking-[0.3px] text-[#797979]"
          }
        >
          {String(order?.status_label ?? "").trim() || (pending ? "待完成" : "已完成")}
        </span>
      </span>
    </button>
  );
}

function incomeAmount(value) {
  return walletMoney(Number(String(value ?? 0).replace(/,/g, "")) || 0);
}

function EarningsTab({ onOpenHistory, services }) {
  const statusMessage = serviceStatusMessage(services, services.petStatus);
  const { income, loading, error, reload } = useIncomeSummary(services.known && !statusMessage);
  if (statusMessage) {
    return (
      <div className="flex flex-col gap-3 px-[15px] pt-5 pb-[30px]">
        <ServiceStatusNotice text={statusMessage} />
      </div>
    );
  }
  const orders = Array.isArray(income?.orders) ? income.orders : [];
  const monthNumber = Number(String(income?.month ?? "").split("-")[1]) || 0;
  const monthHeader = income
    ? [income.label, income.payout_label].map((v) => String(v ?? "").trim()).filter(Boolean).join(" • ")
    : "—";
  return (
    <div className="flex flex-col gap-3 px-[15px] pt-5 pb-[30px]">
      <section className="rounded-2xl bg-[#0091b2] px-5 py-5 text-white">
        <p className="text-sm text-white/80">{monthHeader}</p>
        <p className="mt-2 text-[40px] leading-none font-bold">{income ? incomeAmount(income.completed_amount) : "—"}</p>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/20 pt-4 text-center">
          <div>
            <p className="text-[12px] text-white/75">已完成</p>
            <p className="mt-1 text-lg font-medium">{income ? `${Number(income.completed_count) || 0} 單` : "—"}</p>
          </div>
          <div>
            <p className="text-[12px] text-white/75">待完成</p>
            <p className="mt-1 text-lg font-medium">{income ? incomeAmount(income.pending_amount) : "—"}</p>
          </div>
          <div>
            <p className="text-[12px] text-white/75">今年累計</p>
            <p className="mt-1 text-lg font-medium">{income ? incomeAmount(income.year_amount) : "—"}</p>
          </div>
        </div>
      </section>
      <ShellNotice className="rounded-xl">{incomeSummary.notice}</ShellNotice>
      <section className={`${completedCardClass} p-5`}>
        <h2 className="text-[15px] font-bold text-[#4d5257]">{monthNumber ? `${monthNumber}月` : "本月"}明細</h2>
        <p className="mt-1 text-[12px] text-[#797979]">點擊開啟訂單詳情及報告</p>
        <RegisteredData afterRegistered="即可查看收入明細。">
          {!income && loading ? <WalletLoading className=" py-6" /> : null}
          {!income && !loading && error ? (
            <WalletError message={error} onRetry={reload} className=" py-6" />
          ) : null}
          {income && orders.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#797979]">暫無記錄</p>
          ) : null}
          <ul className="mt-1">
            {orders.map((order, index) => (
              <li key={order?.order_id ?? index}>
                <IncomeDetailRow order={order} />
                {index < orders.length - 1 ? (
                  <div className="ml-[60px] border-b border-[#eef1f4]" aria-hidden />
                ) : null}
              </li>
            ))}
          </ul>
          <TextLink onClick={onOpenHistory}>查看過去紀錄</TextLink>
        </RegisteredData>
      </section>
    </div>
  );
}

function WalletTab({ onOpenWalletHistory, services }) {
  const statusMessage = serviceStatusMessage(services, services.repairStatus);
  const { data, loading, error } = useWallet({ auto: services.known && !statusMessage });
  if (statusMessage) {
    return (
      <div className="flex flex-col gap-3 px-[15px] pt-5 pb-[30px]">
        <ServiceStatusNotice text={statusMessage} />
      </div>
    );
  }
  const available = data?.available ?? 0;
  const quoteTimes = walletQuoteEstimate(available);
  const rows = data?.records.slice(0, 3) ?? [];
  return (
    <div className="flex flex-col gap-3 px-[15px] pt-5 pb-[30px]">
      <section className="rounded-2xl bg-[#0091b2] px-5 py-5 text-white">
        <p className="text-sm text-white/80">儲值金餘額</p>
        <p className="mt-2 text-[40px] leading-none font-bold">{data ? walletMoney(available) : "—"}</p>
        <p className="mt-3 text-sm text-white/85">
          約可報價 {quoteTimes} 次（每次 {money(QUOTE_FEE)}）
        </p>
        <button
          type="button"
          onClick={() => navigate("/balance")}
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-1 rounded-[8px] bg-white text-[15px] font-bold text-[#0091b2] transition active:opacity-90"
        >
          <i className="f7-icons size-5 font-bold text-[#0091b2]" aria-hidden>plus</i>
          增值
        </button>
      </section>
      <ShellNotice className="rounded-xl">
        維修報價每次 {money(QUOTE_FEE)}，客人檢閱報價後才會扣除。寵物任務接單不扣儲值金。
      </ShellNotice>
      <section className={`${completedCardClass} p-5`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-[#4d5257]">最近使用</h2>
          <span className="text-[12px] text-[#797979]">{walletMonthLabel(rows)}</span>
        </div>
        <RegisteredData afterRegistered="即可查看儲值金紀錄。">
          {!data && loading ? <WalletLoading className=" py-6" /> : null}
          {!data && !loading && error ? (
            <WalletError message={error} onRetry={() => loadWallet({ force: true })} className=" py-6" />
          ) : null}
          {data && rows.length === 0 ? <WalletEmpty text="暫無記錄" className=" py-6" /> : null}
          <ul className="mt-1">
            {rows.map((row, index) => (
              <li key={row.id}>
                <div className="flex items-center gap-3 py-3">
                  <WalletRowIcon row={row} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-[#4d5257]">
                      {walletRecordTitle(row)}
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-4 text-[#797979]">
                      {walletRecentMeta(row)}
                    </span>
                  </span>
                  <WalletRecordAmount row={row} />
                </div>
                {index < rows.length - 1 ? (
                  <div className="ml-[52px] border-b border-[#eef1f4]" aria-hidden />
                ) : null}
              </li>
            ))}
          </ul>
          <TextLink onClick={onOpenWalletHistory}>查看全部儲值金紀錄</TextLink>
        </RegisteredData>
      </section>
    </div>
  );
}

/** 過去紀錄最多往回查幾個月的收入（retrieve_third_party_income 一次只回一個月）。 */
const INCOME_HISTORY_MONTHS = 12;

function monthParam(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** 過去紀錄打開時先載入的收入月數（當月 + 上月），之後每次捲到底再載入一個月。 */
const INCOME_HISTORY_INITIAL_MONTHS = 2;

/**
 * 過去紀錄「收入」月份，放在元件外，切換 tab 再回來不會重新請求。
 * `next` = 下一個要載入的月份（0 = 當月，1 = 上月…），month 參數為 Y-m，可跨到上一年。
 */
const incomeHistoryStore = {
  orders: [],
  next: 0,
  loading: false,
  error: "",
  stopped: false,
  owner: null,
  gen: 0,
  inflight: null,
  listeners: new Set(),
};

function setIncomeHistory(patch) {
  Object.assign(incomeHistoryStore, patch);
  for (const listener of incomeHistoryStore.listeners) listener();
}

function incomeHistoryMonth(offset) {
  const now = new Date();
  return monthParam(new Date(now.getFullYear(), now.getMonth() - offset, 1));
}

function incomeHistoryDone() {
  return incomeHistoryStore.stopped || incomeHistoryStore.next >= INCOME_HISTORY_MONTHS;
}

/** 依序載入接下來的 `count` 個月，一次只有一個 retrieve_third_party_income 請求；出錯即停止。 */
function loadIncomeHistoryMonths(count) {
  const store = incomeHistoryStore;
  if (store.inflight) return store.inflight;
  if (incomeHistoryDone() || count <= 0) return Promise.resolve();
  setIncomeHistory({ loading: true, error: "" });
  const gen = store.gen;
  const request = (async () => {
    for (let i = 0; i < count && !incomeHistoryDone(); i++) {
      const month = incomeHistoryMonth(store.next);
      const res = await retrieve_third_party_income({ month });
      if (gen !== store.gen) return;
      if (res?.status !== true) {
        setIncomeHistory({ stopped: true, error: res?.message || "載入收入失敗" });
        break;
      }
      const seen = new Set(store.orders.map((order) => String(order?.order_id ?? "")));
      const added = (Array.isArray(res.data?.orders) ? res.data.orders : []).filter((order) => {
        const id = String(order?.order_id ?? "");
        if (!id) return true;
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      setIncomeHistory({ orders: [...store.orders, ...added], next: store.next + 1 });
    }
  })().finally(() => {
    if (gen !== store.gen) return;
    store.inflight = null;
    setIncomeHistory({ loading: false });
  });
  store.inflight = request;
  return request;
}

/** 出錯後重試：從上次失敗的月份繼續。 */
function retryIncomeHistory() {
  incomeHistoryStore.stopped = false;
  const missing = Math.max(INCOME_HISTORY_INITIAL_MONTHS - incomeHistoryStore.next, 1);
  return loadIncomeHistoryMonths(missing);
}

function useIncomeHistory() {
  const [, force] = useState(0);
  useEffect(() => {
    const listener = () => force((n) => n + 1);
    incomeHistoryStore.listeners.add(listener);
    return () => {
      incomeHistoryStore.listeners.delete(listener);
    };
  }, []);
  return incomeHistoryStore;
}

function incomeOrderTitle(order) {
  const item = String(order?.item ?? "").trim();
  if (item && item !== "-") return item;
  return (
    [order?.group_title, order?.pet_name]
      .map((v) => String(v ?? "").trim())
      .filter(Boolean)
      .join(" · ") || String(order?.service_name ?? "").trim() || "收入"
  );
}

function toNumber(value) {
  const n = Number(String(value ?? 0).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/**
 * 過去紀錄：寵物收入（retrieve_third_party_income orders[]）＋ 儲值金流水（retrieve_third_party_wallet records[]），
 * 按月分組。「全部」兩者都列；「收入」只列寵物收入；「儲值金」只列儲值金流水。
 */
function buildHistory({ filter, wallet, incomeOrders, incomeMonthCount = 0, services }) {
  const entries = [];
  if (filter !== "wallet") {
    for (const order of incomeOrders) {
      entries.push({ kind: "income", order, key: dateSortKey(order?.service_date) });
    }
  }
  if (filter !== "income") {
    for (const record of wallet.data?.records ?? []) {
      entries.push({ kind: "wallet", record, key: dateSortKey(record.createdAt) });
    }
  }
  entries.sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
  const months = [];
  for (const entry of entries) {
    const { key } = entry;
    const id = key ? `${key.slice(0, 4)}-${key.slice(4, 6)}` : "other";
    let month = months.find((item) => item.id === id);
    if (!month) {
      month = {
        id,
        title: key ? `${key.slice(0, 4)}年${Number(key.slice(4, 6))}月` : "其他",
        rows: [],
        income: 0,
        walletIn: 0,
        walletOut: 0,
      };
      months.push(month);
    }
    if (entry.kind === "income") {
      month.rows.push(entry);
      month.income += toNumber(entry.order?.income);
    } else {
      const record = entry.record;
      month.rows.push(entry);
      /* Only real balance changes: 預留 and hold releases (退回) count 0, so a hold + 客人已檢閱 counts once. */
      if (record.balanceDelta > 0) month.walletIn += record.balanceDelta;
      else month.walletOut += record.balanceDelta;
    }
  }
  /* 已載入但沒有紀錄的收入月份也要顯示月份框（儲值金 filter 除外）。 */
  if (filter !== "wallet") {
    for (let i = 0; i < incomeMonthCount; i++) {
      const id = incomeHistoryMonth(i);
      if (months.some((item) => item.id === id)) continue;
      const [y, m] = id.split("-");
      months.push({ id, title: `${y}年${Number(m)}月`, rows: [], income: 0, walletIn: 0, walletOut: 0 });
    }
    months.sort((a, b) => {
      if (a.id === "other") return 1;
      if (b.id === "other") return -1;
      return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
    });
  }
  /* 儲值金 filter 以外，月份的儲值金進出仍按已載入的 wallet 紀錄計算（收入 filter 不列出 wallet 紀錄）。 */
  if (filter === "income") {
    for (const record of wallet.data?.records ?? []) {
      const key = dateSortKey(record.createdAt);
      const month = key ? months.find((item) => item.id === `${key.slice(0, 4)}-${key.slice(4, 6)}`) : null;
      if (!month) continue;
      if (record.balanceDelta > 0) month.walletIn += record.balanceDelta;
      else month.walletOut += record.balanceDelta;
    }
  }
  const showIncome = !services || services.pet;
  const showWallet = !services || services.repair;
  for (const month of months) {
    month.subtitle = [
      showIncome ? `收入 ${money(month.income)}` : "",
      showWallet ? `儲值金 +${money(month.walletIn)} / -${money(Math.abs(month.walletOut))}` : "",
    ]
      .filter(Boolean)
      .join(" • ");
  }
  const hasMore =
    filter !== "income" && Boolean(wallet.data) && wallet.data.currentPage < wallet.data.lastPage;
  return { months, hasMore };
}

function incomeDayLabel(value) {
  const p = dateParts(value);
  return p ? `${Number(p.m)}月${Number(p.d)}日` : "";
}

function IncomeHistoryRow({ order }) {
  const pending = order?.status === "pending";
  return (
    <div className="flex items-center gap-3 py-3">
      <HistoryRowIcon icon="income" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-[#4d5257]">{incomeOrderTitle(order)}</span>
        <span className="mt-0.5 block text-[12px] text-[#797979]">
          {["收入", incomeDayLabel(order?.service_date), order?.order_id ? `#${order.order_id}` : ""]
            .filter(Boolean)
            .join(" • ")}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end text-right">
        <span className="text-sm font-bold text-[#0091b2]">{`+${money(toNumber(order?.income))}`}</span>
        {order?.status_label ? (
          <span
            className={
              pending
                ? "mt-1 inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full bg-[#ffdcdb] px-[10px] text-[12px] font-medium leading-[17px] tracking-[0.3px] text-[#d95959]"
                : "mt-1 inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full border border-[#c6ccd2] bg-white px-[10px] text-[12px] font-medium leading-[17px] tracking-[0.3px] text-[#797979]"
            }
          >
            {order.status_label}
          </span>
        ) : null}
      </span>
    </div>
  );
}

function HistoryRow({ entry }) {
  if (entry.kind === "income") return <IncomeHistoryRow order={entry.order} />;
  const record = entry.record;
  return (
    <div className="flex items-center gap-3 py-3">
      <HistoryRowIcon icon={isCreditRecord(record) ? "topup" : "doc"} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-[#4d5257]">{walletRecordTitle(record)}</span>
        <span className="mt-0.5 block text-[12px] text-[#797979]">
          {["儲值金", walletRecordStamp(record)].filter(Boolean).join(" • ")}
        </span>
      </span>
      <WalletRecordAmount row={record} />
    </div>
  );
}

/**
 * 過去紀錄底部載入：沿用 InfiniteScrollSentinel 的外觀，但只有在上次載入之後使用者真的捲動
 * （scroll／wheel／touchmove）才會載入下一批，列表太短時不會自動連續載入。
 */
/** 找出實際捲動的容器（往上找 overflow auto/scroll），沒有就用整頁。 */
function findScrollParent(node) {
  let el = node.parentElement;
  while (el && el !== document.body && el !== document.documentElement) {
    const overflowY = window.getComputedStyle(el).overflowY;
    if (/(auto|scroll|overlay)/.test(overflowY)) return el;
    el = el.parentElement;
  }
  return null;
}

function readScrollTop(scrollEl) {
  return scrollEl ? scrollEl.scrollTop : window.scrollY || document.documentElement.scrollTop || 0;
}

function ScrollGatedSentinel({ enabled, loading, onLoadMore }) {
  const sentinelRef = useRef(null);
  const scrolledRef = useRef(false);
  const onLoadMoreRef = useRef(onLoadMore);

  useEffect(() => {
    onLoadMoreRef.current = onLoadMore;
  }, [onLoadMore]);

  useEffect(() => {
    if (!enabled || loading) return undefined;
    const node = sentinelRef.current;
    if (!node) return undefined;
    let visible = false;
    /* 只計向下的使用者操作：scrollTop 變大、wheel deltaY > 0、手指向上滑（clientY 變小）。 */
    const scrollEl = findScrollParent(node);
    let lastTop = readScrollTop(scrollEl);
    let touchStartY = null;
    const tryLoad = () => {
      if (!visible || !scrolledRef.current) return;
      scrolledRef.current = false;
      onLoadMoreRef.current();
    };
    const observer = new IntersectionObserver(
      (entries) => {
        visible = Boolean(entries[0]?.isIntersecting);
        tryLoad();
      },
      { root: null, rootMargin: "160px 0px", threshold: 0 },
    );
    observer.observe(node);
    const mark = (down) => {
      scrolledRef.current = down;
      if (down) tryLoad();
    };
    const onScroll = () => {
      const top = readScrollTop(scrollEl);
      const down = top > lastTop;
      const moved = top !== lastTop;
      lastTop = top;
      if (moved) mark(down);
    };
    const onWheel = (event) => {
      if (event.deltaY !== 0) mark(event.deltaY > 0);
    };
    const onTouchStart = (event) => {
      touchStartY = event.touches?.[0]?.clientY ?? null;
    };
    const onTouchMove = (event) => {
      const y = event.touches?.[0]?.clientY;
      if (touchStartY == null || y == null || y === touchStartY) return;
      mark(y < touchStartY);
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [enabled, loading]);

  if (!enabled && !loading) {
    return <div className="h-2" aria-hidden />;
  }

  return (
    <div
      ref={sentinelRef}
      className="flex min-h-10 w-full items-center justify-center py-4"
      aria-busy={loading}
    >
      {loading ? (
        <div className="size-6 animate-spin rounded-full border-2 border-[#d9d9d9] border-t-transparent" aria-label="loading" />
      ) : (
        <div className="h-px w-full max-w-[1px] opacity-0" aria-hidden />
      )}
    </div>
  );
}

function HistoryTab({ filter, onFilterChange, services }) {
  const filters = visibleHistoryFilters(services);
  const activeFilter = filters.some((item) => item.id === filter) ? filter : "all";
  const petEnabled = services.pet && services.petStatus === 2;
  const repairEnabled = services.repair && services.repairStatus === 2;
  const useWalletData = activeFilter !== "income" && repairEnabled;
  const useIncomeData = activeFilter !== "wallet" && petEnabled;
  /* 沒有可載入的啟用服務時顯示的狀態提示 */
  let blockedMessage = "";
  if (activeFilter === "income" && !petEnabled) blockedMessage = serviceStatusMessage(services, services.petStatus);
  else if (activeFilter === "wallet" && !repairEnabled) blockedMessage = serviceStatusMessage(services, services.repairStatus);
  else if (activeFilter === "all" && !petEnabled && !repairEnabled) {
    blockedMessage = services.pet
      ? serviceStatusMessage(services, services.petStatus)
      : serviceStatusMessage(services, services.repairStatus);
  }
  /* 儲值金 filter 不需要 wallet 以外的資料；收入 filter 不主動載入 wallet（已有快取仍可顯示以外不請求）。 */
  /* 收入頁一律載入 wallet 第一頁（共用快取，避免重複請求），以取得 show_income／show_wallet。 */
  const wallet = useWallet();
  const incomeHistory = useIncomeHistory();
  const session = useSession();
  const signedIn = session?.authenticated === true;

  const userId = session?.profile?.id ?? null;

  /* 換了登入者（登出或另一位登入）就清掉已載入的收入月份。 */
  useEffect(() => {
    if (!session) return;
    if (!signedIn || (incomeHistoryStore.owner != null && incomeHistoryStore.owner !== userId)) {
      setIncomeHistory({ orders: [], next: 0, error: "", stopped: false, owner: null, loading: false, gen: incomeHistoryStore.gen + 1, inflight: null });
    }
    if (signedIn && incomeHistoryStore.owner == null) incomeHistoryStore.owner = userId;
  }, [session, signedIn, userId]);

  useEffect(() => {
    if (!signedIn || !services.known) return;
    if (useIncomeData && incomeHistoryStore.next < INCOME_HISTORY_INITIAL_MONTHS) {
      loadIncomeHistoryMonths(INCOME_HISTORY_INITIAL_MONTHS - incomeHistoryStore.next);
    }
  }, [useIncomeData, signedIn, userId, services.known]);

  const incomeReady =
    !useIncomeData || incomeHistory.next >= INCOME_HISTORY_INITIAL_MONTHS || incomeHistory.stopped;
  const { months } = buildHistory({
    filter: activeFilter,
    wallet,
    incomeOrders: useIncomeData ? incomeHistory.orders : [],
    incomeMonthCount: useIncomeData ? incomeHistory.next : 0,
    services,
  });
  const walletHasMore =
    useWalletData && Boolean(wallet.data) && wallet.data.currentPage < wallet.data.lastPage;
  const incomeHasMore = useIncomeData && incomeReady && !incomeHistoryDone();
  const hasMore = walletHasMore || incomeHasMore;
  const waiting =
    (useWalletData && !wallet.data && wallet.loading) || (useIncomeData && !incomeReady && !incomeHistory.error);
  const error =
    months.length === 0
      ? (useWalletData && !wallet.data ? wallet.error : "") ||
        (useIncomeData && incomeHistory.orders.length === 0 ? incomeHistory.error : "")
      : "";
  const moreLoading = wallet.moreLoading || (useIncomeData && incomeReady && incomeHistory.loading);
  const moreError = wallet.moreError || (useIncomeData && incomeReady ? incomeHistory.error : "");

  function retry() {
    if (useWalletData) loadWallet({ force: true });
    if (useIncomeData) retryIncomeHistory();
  }

  /* 捲到底：wallet 下一頁 + 收入再一個月（各自只在尚未載完時），收入同時只有一個請求。 */
  function loadMore() {
    if (walletHasMore && !wallet.moreLoading) loadMoreWallet();
    if (incomeHasMore && !incomeHistoryStore.inflight) loadIncomeHistoryMonths(1);
  }

  function retryMore() {
    if (wallet.moreError) loadMoreWallet();
    if (useIncomeData && incomeHistory.error) retryIncomeHistory();
  }

  return (
    <div className="flex flex-col gap-3 px-[15px] pt-5 pb-[30px]">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="紀錄類型">
        {filters.map((item) => {
          const active = activeFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onFilterChange(item.id)}
              className={
                active
                  ? "inline-flex h-8 items-center rounded-full bg-[#0091b2] px-4 text-[13px] font-bold text-white"
                  : "inline-flex h-8 items-center rounded-full border border-[#c6ccd2] bg-white px-4 text-[13px] font-medium text-[#4d5257]"
              }
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <RegisteredData afterRegistered="即可查看過去紀錄。">
        {blockedMessage ? <ServiceStatusNotice text={blockedMessage} /> : null}
        {!blockedMessage && months.length === 0 && waiting ? <WalletLoading /> : null}
        {!blockedMessage && months.length === 0 && !waiting && error ? (
          <div className={completedCardClass}>
            <WalletError message={error} onRetry={retry} />
          </div>
        ) : null}
        {!blockedMessage && months.length === 0 && !waiting && !error && !hasMore ? (
          <p className={`${completedCardClass} px-4 py-10 text-center text-sm text-[#797979]`}>
            暫無記錄
          </p>
        ) : null}
        {!blockedMessage && months.length > 0 ? (
          <div className="flex flex-col gap-3">
            {months.map((month) => (
              <section key={month.id} className={`${completedCardClass} p-5`}>
                <div>
                  <h2 className="text-[15px] font-bold text-[#4d5257]">{month.title}</h2>
                  <p className="mt-1 text-[12px] text-[#797979]">{month.subtitle}</p>
                </div>
                {month.rows.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#797979]">本月暫無記錄</p>
                ) : null}
                <ul className="mt-1">
                  {month.rows.map((row, index) => (
                    <li key={row.kind === "income" ? `income-${row.order?.order_id}` : `wallet-${row.record.id}`}>
                      <HistoryRow entry={row} />
                      {index < month.rows.length - 1 ? (
                        <div className="ml-[52px] border-b border-[#eef1f4]" aria-hidden />
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : null}
        {blockedMessage ? null : moreError ? (
          <WalletError message={moreError} onRetry={retryMore} className=" px-4 pb-4" />
        ) : (
          <ScrollGatedSentinel enabled={hasMore && !waiting} loading={moreLoading} onLoadMore={loadMore} />
        )}
      </RegisteredData>
    </div>
  );
}

export function IncomeTabBar() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const services = useIncomeVisibility();
  const tab = fallbackTab(incomeTabFromPath(pathname), services);
  const filter = normalizeHistoryFilter(searchParams.get("filter"));
  const tabs = visibleIncomeTabs(services);

  function go(nextTab, nextFilter = filter) {
    const resolvedFilter =
      nextTab === "history" ? normalizeHistoryFilter(nextFilter) : "all";
    router.replace(incomeTabPath(nextTab, resolvedFilter), { scroll: false });
  }

  return (
    <div
      className="grid h-[46px] w-full bg-[#4d5257] text-[14px]"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      role="tablist"
      aria-label="收入分類"
    >
      {tabs.map((item) => {
        const active = tab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => go(item.id, item.id === "history" ? filter : "all")}
            className={`h-full${active ? " font-bold text-white shadow-[inset_0_-3px_0_#28c6ed]" : " font-normal text-[#b9b9b9]"}`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export default function Income() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const services = useIncomeVisibility();
  const pathTab = incomeTabFromPath(pathname);
  const tab = fallbackTab(pathTab, services);
  const filter = normalizeHistoryFilter(searchParams.get("filter"));

  useEffect(() => {
    if (tab !== pathTab) router.replace(incomeTabPath(tab, "all"), { scroll: false });
  }, [tab, pathTab, router]);

  function go(nextTab, nextFilter = filter) {
    const resolvedFilter = nextTab === "history" ? normalizeHistoryFilter(nextFilter) : "all";
    router.replace(incomeTabPath(nextTab, resolvedFilter), { scroll: false });
  }

  return (
    <div>
      {tab === "wallet" ? (
        <WalletTab services={services} onOpenWalletHistory={() => go("history", "wallet")} />
      ) : tab === "history" ? (
        <HistoryTab filter={filter} services={services} onFilterChange={(next) => go("history", next)} />
      ) : (
        <EarningsTab services={services} onOpenHistory={() => go("history", "income")} />
      )}
    </div>
  );
}
