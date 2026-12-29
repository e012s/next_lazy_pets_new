import { money, formatVisitSchedule } from "@/services/functionService";

/* ── review ── */

/**
 * @param {{ review?: number | { stars?: number; text?: string }; reviewText?: string } | null | undefined} doneList
 * @returns {{ stars: number; text: string } | null}
 */
export function resolveListReview(doneList) {
  if (!doneList) return null;
  const { review, reviewText } = doneList;
  if (typeof review === "number") {
    return { stars: review, text: reviewText ?? "" };
  }
  if (review && typeof review === "object") {
    let stars = Number(review.rating);
    if (!Number.isFinite(stars)) stars = Number(review.stars);
    if (!Number.isFinite(stars)) stars = 0;

    let body = text(review.comment);
    if (!body) body = text(review.text);
    if (!body && reviewText) body = String(reviewText);

    const tags = Array.isArray(review.tags) ? review.tags : undefined;
    return { stars, text: body, tags };
  }
  if (reviewText) return { stars: 0, text: reviewText };
  return null;
}

/** `review.created_at` → `YYYY/MM/DD`（詳情客人評價用） */
export function formatReviewDate(createdAt) {
  const raw = text(createdAt);
  if (!raw) return "";
  const slash = raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (slash) {
    return `${slash[1]}/${String(Number(slash[2])).padStart(2, "0")}/${String(Number(slash[3])).padStart(2, "0")}`;
  }
  const ms = Date.parse(raw.replace(" ", "T"));
  if (Number.isFinite(ms)) {
    const d = new Date(ms);
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
  }
  return "";
}

/** 訂單詳情 API `review`（rating、tags、comment、created_at）→ 評價卡 */
export function reviewCardFromAssignment(assignment) {
  const raw = assignment?.raw;
  const rev = raw?.review ?? assignment?.doneList?.review;
  if (!rev || typeof rev !== "object") return null;
  const stars = Number(rev.rating ?? rev.stars ?? 0);
  const comment = text(rev.comment ?? rev.text);
  const tags = Array.isArray(rev.tags) ? rev.tags.map((t) => text(t)).filter(Boolean) : [];
  if (!stars && !comment && !tags.length) return null;
  const author = text(assignment?.contactName ?? raw?.customer_name);
  const date = formatReviewDate(rev.created_at ?? rev.date);
  return {
    stars,
    text: comment,
    tags: tags.length ? tags : undefined,
    author: author || undefined,
    date: date || undefined,
  };
}

/** 已完成訂單詳情頁評價（API 優先，含標籤與「客人 · 日期」） */
export function resolveCompletedPageReview(assignment) {
  const fromApi = reviewCardFromAssignment(assignment);
  if (fromApi) return fromApi;
  const done = assignment?.doneList;
  const legacy = resolveListReview(done);
  if (legacy && (legacy.stars || legacy.text || legacy.tags?.length)) {
    const r = done?.review;
    const tags = legacy.tags ?? (Array.isArray(done?.reviewTags) ? done.reviewTags : undefined);
    return {
      stars: legacy.stars,
      text: legacy.text,
      tags,
      author: assignment.contactName || done?.reviewAuthor || undefined,
      date: (() => {
        const d = formatReviewDate(done?.reviewDate ?? r?.created_at ?? r?.date);
        return d || undefined;
      })(),
    };
  }
  return { empty: true };
}

/** `completed_date` 所在月的翌月 7 號 → `YYYY/MM/07`。 */
function payoutDateNextMonth7th(reference) {
  const raw = text(reference);
  const iso = raw.replace(/\//g, "-");
  const day = iso.slice(0, 10);
  const parsed = Date.parse(day.length === 10 ? `${day}T12:00:00` : iso.replace(" ", "T"));
  if (!Number.isFinite(parsed)) return "—";
  const base = new Date(parsed);
  const payout = new Date(base.getFullYear(), base.getMonth() + 1, 7);
  return `${payout.getFullYear()}/${String(payout.getMonth() + 1).padStart(2, "0")}/07`;
}

/** 發放日：僅用 `completed_date`；沒有則「—」。 */
export function payoutDateLabel(completedDate) {
  if (!text(completedDate)) return "—";
  return payoutDateNextMonth7th(completedDate);
}

/** @param {number | { stars?: number; text?: string; reviewText?: string } | null | undefined} review */
export function reviewStarCount(review) {
  if (typeof review === "number") return review;
  if (review && typeof review === "object") return review.stars ?? 0;
  return 0;
}

/** @param {number | { text?: string; reviewText?: string } | null | undefined} review */
export function reviewQuoteText(review, reviewText) {
  if (typeof review === "object" && review?.text) return review.text;
  if (typeof review === "object" && review?.reviewText)
    return review.reviewText;
  return reviewText ?? "";
}

/* ── orderServiceFlow ── */

/** Elapsed MM:SS for list badge (e.g. 進行中 23:41). */
export function formatServiceElapsed(startedAtMs, now = Date.now()) {
  const totalSec = Math.max(0, Math.floor((now - startedAtMs) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Clock time for report status card (e.g. 09:02). */
export function formatStartedClock(startedAtMs) {
  const d = new Date(startedAtMs);
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
}

/* ── report ── */

// Mapping helpers for the shared ServiceReport (pet + repair). Pure functions, safe on server.
const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const PET_KIND = { walk: "散步", groom: "美容", feed: "餵食", sit: "照顧" };

export function petName(a) {
  return (a?.subtitle ?? "").split(/[·・]/)[0]?.trim() ?? "";
}

export function petShortTitle(a) {
  if (!a) return "";
  const name = petName(a);
  const kind =
    PET_KIND[a.kind] ?? (a.title ?? "").replace(/^寵物/, "").split(/\s/)[0];
  return name && kind ? `${name}${kind}` : (a.title ?? "").slice(0, 8);
}

export function reportScreenTitle(short) {
  return short ? `今日服務 ・ ${short}` : "今日服務";
}

function wholeMoney(n) {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export function petReportFields(a) {
  const parts = (a.subtitle ?? "")
    .split(/[·・]/)
    .map((s) => s.trim())
    .filter(Boolean);
  /* 有結構化寵物資料就直接用；否則按 名稱 · 類型 · 品種 · 體型（4 段）或舊的 名稱 · 品種 · 體型（3 段）取 */
  const pet = a.raw?.pet && typeof a.raw.pet === "object" ? a.raw.pet : null;
  const [name, breed, size] = pet
    ? [text(pet.name), text(pet.breed), text(pet.size_label || pet.size)]
    : parts.length >= 4
    ? [parts[0], parts[2], parts[3]]
    : [parts[0], parts[1], parts[2]];
  const time = (a.schedule ?? "").replace(/^今日\s*/, "");
  const bannerWhen =
    a.id === "CL52345" ? "2026/09/06（日）09:00 – 10:00" : a.schedule ?? "";
  const shortPlace = (a.place || a.mapQuery || "").trim();
  return {
    id: a.id,
    headerTitle: reportScreenTitle(petShortTitle(a)),
    bannerWhen: bannerWhen || time,
    statusBadge: a.status === "done" ? "已完成" : a.badge ?? "進行中",
    bannerDetail: [breed && name ? `${breed}${name}` : breed || name, size, shortPlace]
      .filter(Boolean)
      .join(" ・ "),
    startedAt:
      a.serviceStartedAtMs != null
        ? formatStartedClock(a.serviceStartedAtMs)
        : a.id === "CL52345"
        ? "09:02"
        : time.match(/\d{2}:\d{2}/)?.[0] ?? "09:00",
    photoSectionTitle: "上載相片／影片",
    photoRangeLabel: "（3–4 個，必填）",
    photoHint: "客人即時見到 · 影片最大 15MB",
    photoLabels: ["相片", "相片", "相片", "相片"],
    messageLabel: "給客人留言",
    messagePlaceholder: "例如：今日好精神，行咗45分鐘，飲水正常。",
    defaultMessage:
      a.id === "CL52345"
        ? "多多今日好精神，行咗45分鐘，飲水正常，落樓下公園同小狗玩咗一陣！"
        : "",
    footerHint: "客人即時收到\n訂單完成後，入下月 7 號結算",
    backHref: "/orders",
    readOnly: a.status === "done",
    initialPhotos: a.id === "CL52345" ? 2 : 0,
  };
}

/** 寄宿今日日誌頂部橫幅與 mock 預填（其餘文案在 ServiceReport `dailyLog`）。 */
export function boardingDailyLogFields(assignment, log = {}) {
  return {
    id: assignment.id,
    bannerWhen: log.bannerWhen ?? assignment.schedule,
    statusBadge: log.statusBadge ?? "寄宿中",
    bannerDetail: log.bannerDetail ?? assignment.subtitle,
    initialPhotos: log.initialPhotos ?? 0,
    defaultMessage: log.defaultMessage ?? "",
  };
}

export function repairReportFields(o) {
  const m = (o.schedule ?? "").match(
    /(\d{4})\/(\d{2})\/(\d{2}).*?(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/,
  );
  let bannerWhen = o.schedule ?? "";
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    bannerWhen = `${m[1]}/${m[2]}/${m[3]}（${WEEK[d.getDay()]}）${m[4]} – ${
      m[5]
    }`;
  }
  const quote = Number(String(o.pay ?? "").replace(/[^\d.]/g, "")) || 0;
  const area = (o.place ?? "").slice(0, 2); // e.g. 沙田石門… → 沙田
  return {
    id: o.id,
    headerTitle: reportScreenTitle(o.title),
    bannerWhen,
    statusBadge:
      o.status === "done"
        ? "已完成"
        : o.id === "CL52380"
        ? "進行中 1:12:40"
        : o.badge ?? "進行中",
    bannerDetail: [
      o.title,
      area,
      quote ? `報價 ${wholeMoney(quote)}` : null,
      quote ? `到手 ${wholeMoney(quote * 0.8)}` : null,
    ]
      .filter(Boolean)
      .join(" ・ "),
    startedAt: o.id === "CL52380" ? "14:05" : m?.[4] ?? "09:00",
    photoSectionTitle: "完工相片",
    photoHint: "建議：安裝前 / 安裝後 / 型號標籤 · 影片最大 15MB",
    photoLabels: ["安裝前", "安裝後", "型號標籤", "其他"],
    messageLabel: "完工說明",
    messagePlaceholder: "例如：已更換 1.5 匹分體機，試機正常。",
    defaultMessage:
      o.id === "CL52380"
        ? "已更換 1.5 匹分體機，試機正常，舊機已搬走。保養 12 個月。"
        : "",
    footerHint: "一擊：發送相片 + 說明俾客人 → 訂單完成 → 入下月 7 號結算",
    backHref: "/orders",
    readOnly: o.status === "done",
    initialPhotos: o.id === "CL52380" ? 3 : 0,
  };
}

/* ── completedFilters ── */

/** @param {{ kind?: string }} order */
export function orderServiceFilterKey(order) {
  return order.kind === "repair" ? "repair" : "pet";
}

/** @param {{ serviceMonth?: number; schedule?: string; headerSchedule?: string; startDate?: string }} order */
export function getServiceMonth(order) {
  if (order.serviceMonth != null) return order.serviceMonth;
  const text = [order.startDate, order.headerSchedule, order.schedule]
    .filter(Boolean)
    .join(" ");
  const zh = text.match(/(\d{1,2})月/);
  if (zh) return Number(zh[1]);
  const iso = text.match(/\/(\d{2})\//);
  if (iso) return Number(iso[1]);
  return null;
}

export function formatDoneMonthLabel(month) {
  return `${month}月`;
}

/** Month filter choices: 1月 … 12月 */
export const DONE_MONTH_FILTER_OPTIONS = Array.from(
  { length: 12 },
  (_, i) => i + 1,
);

/** @param {ReturnType<typeof mapMyOrder>[]} orders */
export function filterCompletedOrders(orders, { month, serviceId }) {
  return orders.filter((order) => {
    if (order.tab !== "done") return false;
    if (month != null && getServiceMonth(order) !== month) return false;
    if (serviceId != null && serviceId !== "all" && orderServiceFilterKey(order) !== serviceId)
      return false;
    return true;
  });
}

/* ── detailModel ── */

/** @param {ReturnType<typeof mapMyOrder>} assignment */
export function resolveMyOrderDetailLayout(assignment) {
  if (!assignment) return null;
  if (assignment.detailLayout) return assignment.detailLayout;
  if (assignment.kind === "repair") return "repair";
  if (assignment.kind === "boarding") return "boarding";
  if (assignment.kind === "walk" && assignment.packageMeta)
    return "walkPackage";
  return "default";
}

const ADDRESS_AFTER_ACCEPT = /接單後顯示詳細地址/;

/** @param {ReturnType<typeof mapMyOrder>} assignment */
function resolveRepairArea(assignment) {
  const place = assignment.place ?? "";
  if (assignment.status === "done" || assignment.tab === "done") {
    return place;
  }
  if (place && !ADDRESS_AFTER_ACCEPT.test(place)) {
    return place;
  }
  return assignment.areaDetail ?? "—";
}

/** @param {ReturnType<typeof mapMyOrder>} assignment */
export function repairDetailFromAssignment(assignment) {
  return {
    metaLines: assignment.metaLines ?? [],
    quoteMain: assignment.quoteMain ?? "—",
    quoteBudget: assignment.quoteBudget ?? "",
    schedule: assignment.scheduleDetail ?? assignment.schedule ?? "—",
    area: resolveRepairArea(assignment),
    repairDetailText: assignment.repairDetailText ?? "—",
  };
}

/* ── mapOrderGroup ── */

function text(value) {
  return String(value ?? "").trim();
}

function orderKey(group) {
  const id =
    group.first_order_id ?? group.order_ids?.[0] ?? group.order_group_id;
  return id != null ? String(id) : "";
}

function inferPetKind(group) {
  const blob = `${text(group.group_title)} ${text(group.service_item)} ${text(
    group.service_name,
  )}`;
  if (/寄宿|寄養|過夜/.test(blob)) return "boarding";
  if (/美容|沖涼|修剪/.test(blob)) return "groom";
  return "walk";
}

function formatPetSubtitle(group) {
  const pet = group.pet;
  if (!pet || typeof pet !== "object") return text(group.service_item);
  const parts = [pet.name, pet.type_label || pet.type, pet.breed, pet.size_label || pet.size]
    .map(text)
    .filter(Boolean);
  return parts.join(" · ") || text(group.service_item);
}

function formatSchedule(group, kind) {
  const date = text(group.service_date);
  const time = text(group.service_time);
  const end = text(group.end_date);
  if (kind === "boarding" && date && end) {
    return `${date} 入住 · ${end} 退房${time ? ` · ${time}` : ""}`;
  }
  if (date && time) return `${date} · ${time}`;
  return date || time || text(group.service_day);
}

function formatArea(group) {
  const district = text(group.district);
  if (district) return `${district}（接單後顯示詳細地址）`;
  const address = text(group.address);
  if (address) return address;
  return "（接單後顯示詳細地址）";
}

function formatPetPay(group) {
  const income = group.total_income;
  const fees = group.total_fees;
  const pending = group.pending_orders;
  const unit = text(group.unit_label);

  let payMain = "";
  if (income != null && income !== "") {
    payMain = money(income);
    if (unit) {
      payMain = unit.startsWith("/")
        ? `${payMain}${unit}`
        : `${payMain}/${unit}`;
    }
  } else if (Array.isArray(group.orders) && group.orders[0]?.income != null) {
    payMain = money(group.orders[0].income);
  } else {
    payMain = "—";
  }

  const notes = [];
  if (pending != null && Number(pending) > 0) {
    notes.push(`${pending}次`);
  }
  if (fees != null && fees !== "") {
    notes.push(money(fees));
  }
  const payNote = notes.length
    ? notes.join(" · ")
    : text(group.commission_rate ? `抽成 ${group.commission_rate}%` : "固定價");

  return { payMain, payNote };
}

/** Map workspace `order_groups[]` entry → `FindTaskCard` pet `task` shape. */
export function mapPetOrderGroupToTask(group) {
  const kind = inferPetKind(group);
  const title =
    text(group.group_title) ||
    text(group.service_item) ||
    text(group.service_name) ||
    "寵物服務";
  const { payMain, payNote } = formatPetPay(group);
  const scheduleLabel = kind === "boarding" ? "入住／退房" : "服務日期";

  return {
    id: orderKey(group),
    orderGroupId: group.order_group_id ?? null,
    orderIds: Array.isArray(group.order_ids) ? group.order_ids.map(String) : [],
    service: "pet",
    kind,
    serviceIcon: text(group.service_icon) || null,
    title,
    subtitle: formatPetSubtitle(group),
    publishedAt: text(group.created_at) ? `${text(group.created_at)} 發佈` : "",
    payMain,
    payNote,
    scheduleLabel,
    schedule: formatSchedule(group, kind),
    areaLabel: "地區",
    area: formatArea(group),
    raw: group,
  };
}

function repairSchedule(o, base) {
  if (
    !text(o.service_date) &&
    (o.as_soon_as_possible === true || text(o.service_time_slot) === "儘快")
  ) {
    return text(o.service_time_slot) || "儘快";
  }
  const start = text(o.service_time);
  const end = text(o.service_time_end);
  if (base && start && end && base.endsWith(start)) return `${base} – ${end}`;
  return base;
}

function repairMedia(o) {
  return [
    ...(Array.isArray(o.photos) ? o.photos : []),
    ...(Array.isArray(o.videos) ? o.videos : []),
  ].filter((src) => typeof src === "string" && src.trim());
}

/** 報價狀態（v1.12 retrieve_third_party_quotes status）：1 已提交、2 已選中、3 未選中、4 已撤回、5 已逾期 */
const QUOTE_STATUS_NAME = {
  1: "已提交",
  2: "已選中",
  3: "未選中",
  4: "已撤回",
  5: "已逾期",
};

function repairBadge(group) {
  const q = group.my_quote;
  if (q && typeof q === "object") {
    const status = Number(q.status);
    // 已提交（或沒有 status）沿用「已報價」；其他狀態顯示文件的狀態名稱
    if (q.status != null && status !== 1 && QUOTE_STATUS_NAME[status]) {
      return QUOTE_STATUS_NAME[status];
    }
    return "已報價";
  }
  return "待報價";
}

function quoteNumber(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** 報價名額已滿：API 有 quote_count／quote_limit 且已達上限；自己已報價或 API 沒給數值時不擋（維持原本行為）。 */
export function isRepairQuoteFull(job) {
  if (!job || job.hasQuoted) return false;
  const count = quoteNumber(job.quoteCount);
  const limit = quoteNumber(job.quoteLimit);
  if (count == null || limit == null) return false;
  return count >= limit;
}

/** Map workspace `order_groups[]` entry → `FindTaskCard` repair `job` shape. */
export function mapRepairOrderGroupToJob(group) {
  const title =
    text(group.group_title) ||
    text(group.service_item) ||
    text(group.service_name) ||
    "維修服務";
  const id = orderKey(group);
  const budget = text(group.budget_range) || "—";
  const quoteFee = group.quote_fee != null ? Number(group.quote_fee) : 0;
  const schedule = repairSchedule(group, formatSchedule(group, "repair"));
  const listDetail =
    text(group.customer_note) || text(group.service_item) || "—";
  const quoteCount = quoteNumber(group.quote_count);
  const quoteLimit = quoteNumber(group.quote_limit);

  return {
    id,
    orderGroupId: group.order_group_id ?? null,
    firstOrderId: group.first_order_id,
    serviceIcon: text(group.service_icon) || null,
    title,
    badge: repairBadge(group),
    hasQuoted: Boolean(group.my_quote),
    published: text(group.created_at) ? `${text(group.created_at)} 發佈` : "",
    expires: "",
    budgetLabel: budget,
    quoteFee,
    schedule,
    area: formatArea(group),
    listDetail,
    quoteCount,
    quoteLimit,
    quoteRemaining:
      quoteCount != null && quoteLimit != null
        ? Math.max(0, quoteLimit - quoteCount)
        : null,
    raw: group,
  };
}

/* ── myOrders：retrieve_third_party_my_orders → 我的訂單卡片／詳情 ── */

/** 我的訂單 tab → API `tab` */
export const MY_ORDER_TAB_NO = { today: 1, upcoming: 2, done: 3 };

function petLine(pet, full = false) {
  if (!pet || typeof pet !== "object") return "";
  const size = [pet.size_label || pet.size, pet.weight ? pet.weight + "kg" : ""]
    .map(text)
    .filter(Boolean)
    .join(" ");
  const parts = [pet.name, pet.type_label || pet.type, pet.breed, full ? size : pet.size_label || pet.size];
  if (full) parts.push(pet.age ? pet.age + "歲" : "", pet.gender_label, pet.sterilization_label);
  return parts.map(text).filter(Boolean).join(" · ");
}

/** 額外項目：extra_services[]（extra_service_name）或 extras 文字 */
function extrasText(o) {
  if (Array.isArray(o.extra_services)) {
    const names = o.extra_services
      .map((e) => text(typeof e === "object" && e ? e.extra_service_name : e))
      .filter(Boolean);
    if (names.length) return names.join(" · ");
  }
  return Array.isArray(o.extras) ? o.extras.map(text).filter(Boolean).join(" · ") : text(o.extras);
}

/** 訂單總額後的「（含…）」：includes（字串或陣列），沒有就用 extra_services 名稱 */
function feeIncludesText(o) {
  const list = Array.isArray(o.includes)
    ? o.includes
    : text(o.includes)
      ? text(o.includes).split(/\s*[·、,，]\s*/)
      : Array.isArray(o.extra_services)
        ? o.extra_services.map((e) => (typeof e === "object" && e ? e.extra_service_name : e))
        : [];
  return list
    .map((v) => text(typeof v === "object" && v ? v.extra_service_name ?? v.name : v))
    .filter(Boolean)
    .join(" · ");
}

/** 寵物詳情資料行（v1.13 retrieve_third_party_order_detail），沒有的欄位不顯示 */
function petDetailRows(o, notes, boarding) {
  const pet = o.pet && typeof o.pet === "object" ? o.pet : {};
  const personality = text(o.personality) || (Array.isArray(pet.personality_tags) && pet.personality_tags.length
    ? pet.personality_tags.map(text).filter(Boolean).join(" · ")
    : text(pet.personality));
  const health = [o.health || pet.health, pet.medication].map(text).filter(Boolean).join(" · ");
  const emergency = [o.emergency_name || pet.emergency_name, o.emergency_phone || pet.emergency_phone].map(text).filter(Boolean).join(" · ");
  const rows = [
    ["pet", "寵物資料", petLine(pet, true)],
    ["heart", "性格", personality],
    ["health", "健康狀況", health],
    ["vet", "指定獸醫", text(o.vet) || text(pet.vet_clinic)],
    ["phone", "緊急聯絡人", emergency],
    ["pin", boarding ? "寄宿地址" : "服務地址", text(o.address)],
    ["pin", "接送地址", text(o.pickup_address) || text(o.detail?.pickup_address)],
    ["plus", "額外項目", extrasText(o)],
  ];
  return [
    ...rows.filter(([, , value]) => value).map(([icon, label, value]) => ({ icon, label, value })),
    ...notes.map(([label, v]) => ({ icon: "plus", label, value: text(v) })),
  ];
}

function monthOf(date) {
  const m = text(date).match(/^\d{4}[/-](\d{1,2})/);
  return m ? Number(m[1]) : null;
}

function parseApiTime(value) {
  const ms = Date.parse(text(value).replace(" ", "T"));
  return Number.isFinite(ms) ? ms : null;
}

/** API 有就用，沒有的欄位留空（畫面顯示「—」或不顯示），不再用 mock。 */
export function mapMyOrder(o, tab = "today") {
  const service = Number(o.service);
  const kind = service === 1 ? "repair" : inferPetKind(o);
  const done = Number(o.status) === 4;
  const startedMs = done ? null : parseApiTime(o.started_at);
  const status = done ? "done" : startedMs != null ? "in_progress" : "accepted";
  const title =
    text(o.group_title) ||
    text(o.service_item) ||
    text(o.service_name) ||
    (service === 1 ? "維修服務" : "寵物服務");
  const pet = petLine(o.pet);
  let schedule = [
    text(o.service_date),
    text(o.service_day),
    text(o.service_time),
  ]
    .filter(Boolean)
    .join(" ");
  if (service === 1) schedule = repairSchedule(o, schedule);
  const place = text(o.address) || text(o.district);
  const hasIncome = o.income != null && o.income !== "";
  const budget = text(o.budget_range);
  const payMain = hasIncome ? money(o.income) : budget || "—";
  const payNote = hasIncome
    ? o.duration
      ? `${o.duration}小時`
      : ""
    : service === 1
    ? "客人預算"
    : "";
  const notes = [
    ["客人備註", o.customer_note],
    ["訂單備註", o.order_note],
  ].filter(([, v]) => text(v));

  return {
    id: String(o.order_id),
    orderGroupId: o.order_group_id ?? null,
    service,
    kind,
    serviceIcon: text(o.service_icon) || null,
    status,
    tab: done ? "done" : tab === "upcoming" ? "upcoming" : "today",
    detailLayout:
      kind === "repair"
        ? "repair"
        : "boarding",
    title,
    code: `#${o.order_id}`,
    subtitle: pet || text(o.service_item),
    badge: done
      ? "已完成"
      : text(o.status_name) || (startedMs != null ? "進行中" : "已接單"),
    badgeTone:
      done || tab === "upcoming" ? "ok" : startedMs != null ? "alert" : "brand",
    payMain,
    payNote,
    scheduleLabel:
      kind === "boarding"
        ? "入住 / 退房"
        : done || kind === "repair"
        ? "服務時間"
        : "服務開始",
    schedule,
    headerSchedule: schedule,
    scheduleDetail: schedule,
    headerPetLine: pet ? `· ${pet}` : "",
    petProfile: pet,
    placeLabel: "地址",
    place,
    placeRevealed: place,
    mapQuery: text(o.map_address) || place,
    customerNote: text(o.customer_note),
    contactName: text(o.customer_name),
    contactPhone:
      text(o.customer_phone) || (service === 1 ? text(o.contact_phone) : ""),
    detailRows:
      kind === "repair"
        ? [
            ...(pet ? [{ icon: "pet", label: "寵物資料", value: pet }] : []),
            ...notes.map(([label, v]) => ({ icon: "plus", label, value: text(v) })),
          ]
        : petDetailRows(o, notes, kind === "boarding"),
    fee: hasIncome
      ? {
          orderTotalLabel: feeIncludesText(o)
            ? "訂單總額（含" + feeIncludesText(o) + "）"
            : "訂單總額",
          orderTotal: Number(o.fees) || 0,
          income: Number(o.income) || 0,
          incomeLabel: "你的收入",
          payoutNote: "",
          showPlatformFee: false,
        }
      : null,
    logs: [],
    serviceStartedAtMs: startedMs,
    endAt: text(o.end_at),
    checkoutAt: kind === "boarding" ? text(o.end_at) : "",
    serviceMonth: monthOf(o.completed_date) ?? monthOf(o.service_date),
    reportCount: Number(o.report_count) || 0,
    logsComplete: typeof o.logs_complete === "boolean" ? o.logs_complete : null,
    /* v1.13 訂單詳情 can_start／can_report／can_complete；列表沒有這些欄位時為 null */
    canStart: detailFlag(o.can_start),
    canReport: detailFlag(o.can_report),
    canComplete: detailFlag(o.can_complete),
    metaLines: [schedule].filter(Boolean),
    /* 維修：自己的報價在詳情 my_quote（已完成也保留）；沒有價錢時退回 fees */
    quoteMain:
      kind === "repair" && o.my_quote && typeof o.my_quote === "object"
        ? quotePriceLabel(o.my_quote) !== "—"
          ? quotePriceLabel(o.my_quote)
          : o.fees != null && o.fees !== ""
          ? money(o.fees)
          : "—"
        : "—",
    quoteBudget: budget ? `客人預算 ${budget}` : "",
    repairDetailText:
      text(o.customer_note) ||
      text(o.order_note) ||
      text(o.service_item) ||
      "—",
    doneList: done
      ? {
          scheduleLine: text(o.completed_date) || schedule,
          reportsSent: Number(o.report_count) || 0,
          payMain,
          payNote: payoutDateLabel(o.completed_date),
          /* v1.9 review：rating、tags、comment、created_at */
          review:
            o.review && typeof o.review === "object"
              ? {
                  stars: Number(o.review.rating) || 0,
                  text: text(o.review.comment),
                  tags: o.review.tags,
                  date: text(o.review.created_at),
                }
              : null,
        }
      : undefined,
    raw: o,
  };
}

/** 自己的報價（retrieve_third_party_quotes / my_quote）→ 「你的報價」文字 */
export function quotePriceLabel(q) {
  if (!q) return "—";
  if (Number(q.price_type) === 2)
    return `${money(q.price_min)} - ${money(q.price_max)}`;
  if (Number(q.price_type) === 3) return "需要上門檢查後再報價";
  return q.price != null ? money(q.price) : "—";
}

export function quoteHasPrice(q) {
  if (!q || typeof q !== "object") return false;
  if (Number(q.price_type) === 3) return true;
  if (Number(q.price_type) === 2)
    return (
      (q.price_min != null && q.price_min !== "") ||
      (q.price_max != null && q.price_max !== "")
    );
  return q.price != null && q.price !== "";
}

/** Prefer a quote object that actually has a price (pool my_quote, then API). */
export function pickQuote(...candidates) {
  const list = candidates.filter(
    (q) => q && typeof q === "object" && !Array.isArray(q),
  );
  return list.find(quoteHasPrice) ?? list[0] ?? null;
}

function hhmm(value) {
  const s = String(value ?? "").trim();
  return /^\d{2}:\d{2}/.test(s) ? s.slice(0, 5) : s;
}

/** Suggested visit time from a stored quote, or "" if following the guest's time. */
export function quoteSuggestedVisit(q) {
  if (!q || Number(q.visit_time_type) !== 2) return "";
  const date = String(q.visit_date ?? "")
    .trim()
    .replaceAll("-", "/");
  return formatVisitSchedule(
    date,
    hhmm(q.visit_time_from),
    hhmm(q.visit_time_to),
  );
}

export function quoteCustomerMessage(q) {
  return text(q?.message ?? q?.note ?? q?.remark);
}

/** 單筆報告的相片 + 影片（API：photos[]、videos[]） */
export function reportRowMedia(r) {
  const photos = (Array.isArray(r?.photos) ? r.photos : [])
    .filter((src) => typeof src === "string" && src.trim())
    .map((src) => ({ type: "photo", src: src.trim() }));
  const videos = (Array.isArray(r?.videos) ? r.videos : [])
    .filter((src) => typeof src === "string" && src.trim())
    .map((src) => ({ type: "video", src: src.trim() }));
  return [...photos, ...videos];
}

/** 報告（retrieve_third_party_order_reports）→ 寄宿每日日誌（用 created_at 自己分日） */
function localDay(value) {
  const d = new Date(text(value).replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return text(value).slice(0, 10) || "—";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayLabel(day, today) {
  const m = day.match(/^\d{4}-(\d{2})-(\d{2})$/);
  const label = m ? `${Number(m[1])}月${Number(m[2])}日` : day;
  return day === today ? `${label}（今日）` : label;
}

/**
 * 寄宿每日日誌（跟原版一樣：最新在上，今日未有報告就顯示「待更新」）。
 * @param {object[]} reports retrieve_third_party_order_reports
 * @param {{ pendingToday?: boolean }} [opts] 寄宿中且報告已載入 → 今日未更新就加「待更新」
 */
export function reportsToLogs(
  reports,
  { pendingToday = false, detail = null } = {},
) {
  const nights =
    detail && typeof detail === "object" && (detail.nightly === true || detail.nightly === 1) && Array.isArray(detail.nights)
      ? detail.nights
      : null;
  if (nights) return nightsToLogs(nights, { pendingToday, logDue: detail.log_due });
  const today = localDay(new Date().toISOString());
  const byDay = new Map();
  for (const r of reports ?? []) {
    const day = localDay(r.created_at);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(r);
  }
  const days = [...byDay.entries()].sort(([a], [b]) => (a < b ? 1 : -1));
  const todayUpdated = (byDay.get(today) ?? []).some((r) => !isReportWithdrawn(r));
  const pending =
    pendingToday && !todayUpdated
      ? [{ dateLabel: dayLabel(today, today), badge: "待更新", pending: true }]
      : [];
  return pending.concat(
    days.map(([day, list]) => ({
      dateLabel: dayLabel(day, today),
      badge: `已更新 ${list.length} 次`,
      media: list.flatMap((r) => reportRowMedia(r)),
      body: list
        .map((r) => text(r.message))
        .filter(Boolean)
        .map((m) => `「${m}」`)
        .join("\n"),
      footer: (() => {
        const ms = Date.parse(
          text(list[list.length - 1].created_at).replace(" ", "T"),
        );
        return Number.isFinite(ms)
          ? `${formatStartedClock(ms)} 已發送`
          : "已發送";
      })(),
    })),
  );
}

function logFooter(list) {
  const ms = Date.parse(
    text(list[list.length - 1]?.created_at).replace(" ", "T"),
  );
  return Number.isFinite(ms) ? `${formatStartedClock(ms)} 已發送` : "已發送";
}

/**
 * 寄宿每日日誌：用 retrieve_third_party_order_reports 的 detail.nights[] 按晚分組（最新一晚在上）。
 * 今日那一晚：API 有 log_due 就跟 log_due，否則沿用「今日未有未撤回日誌 → 待更新」。
 */
function nightsToLogs(nights, { pendingToday = false, logDue } = {}) {
  const today = localDay(new Date().toISOString());
  const rows = nights
    .filter((n) => n && typeof n === "object")
    .map((n) => ({
      day: text(n.service_date).replaceAll("/", "-").slice(0, 10),
      isToday: n.is_today === true || n.is_today === 1,
      list: Array.isArray(n.reports) ? n.reports : [],
    }))
    .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  const todayRow = rows.find((r) => r.isToday || r.day === today);
  const todayUpdated = (todayRow?.list ?? []).some((r) => !isReportWithdrawn(r));
  const due =
    logDue === true || logDue === 1
      ? true
      : logDue === false || logDue === 0
        ? false
        : !todayUpdated;
  const out = [];
  if (pendingToday && due) {
    if (todayRow && todayRow.list.length === 0) {
      todayRow.pending = true;
    } else if (!todayRow) {
      out.push({ dateLabel: dayLabel(today, today), badge: "待更新", pending: true });
    }
  }
  for (const row of rows) {
    if (row.pending) {
      out.push({ dateLabel: dayLabel(row.day, today), badge: "待更新", pending: true });
      continue;
    }
    if (row.list.length === 0) continue;
    out.push({
      dateLabel: dayLabel(row.day, today),
      badge: `已更新 ${row.list.length} 次`,
      media: row.list.flatMap((r) => reportRowMedia(r)),
      body: row.list
        .map((r) => text(r.message))
        .filter(Boolean)
        .map((m) => `「${m}」`)
        .join("\n"),
      footer: logFooter(row.list),
    });
  }
  return out;
}

/** 訂單池卡片（retrieve_third_party_new_orders）→ PoolOrderDetail model */
export function poolDetailModel(group) {
  const repair = Number(group.service) === 1;
  const card = repair
    ? mapRepairOrderGroupToJob(group)
    : mapPetOrderGroupToTask(group);
  const rows = repair
    ? [
        { icon: "pay", label: "客人預算", value: card.budgetLabel },
        { icon: "calendar", label: "指定服務日期", value: card.schedule },
        { icon: "pin", label: "地區", value: card.area },
        { icon: "plus", label: "維修詳情", value: card.listDetail },
      ]
    : [
        { icon: "pet", label: "寵物資料", value: card.subtitle || "—" },
        {
          icon: "calendar",
          label: card.scheduleLabel,
          value: card.schedule || "—",
        },
        { icon: "pin", label: "地區", value: card.area },
        ...(text(group.customer_note)
          ? [
              {
                icon: "plus",
                label: "客人備註",
                value: text(group.customer_note),
              },
            ]
          : []),
      ];
  const media = repair ? repairMedia(group) : [];
  return {
    title: card.title,
    code: card.id,
    serviceIcon: card.serviceIcon ?? null,
    headerIcon: repair
      ? "repair"
      : card.kind === "boarding"
      ? "boarding"
      : "walk",
    metaLines: [repair ? card.published : card.publishedAt].filter(Boolean),
    notice: null,
    boardingDates: null,
    rows,
    photoCount: media.length,
    photos: media,
    fee: repair
      ? null
      : {
          orderTotal: Number(group.total_fees) || 0,
          orderTotalLabel: "訂單總額",
          income: Number(group.total_income) || 0,
          incomeLabel: "你的收入",
          incomeFormula:
            group.commission_rate != null
              ? `平台抽成 ${group.commission_rate}%`
              : "",
          payoutNote: "",
        },
    card,
    notFoundMessage: "找不到這張訂單。",
  };
}

export function isReportWithdrawn(r) {
  return r?.withdrawn === true || r?.withdrawn === 1;
}

function reportCreatedTimeLabel(createdAt) {
  const at = text(createdAt);
  const ms = Date.parse(at.replace(" ", "T"));
  if (Number.isFinite(ms)) return formatStartedClock(ms);
  const m = at.match(/(\d{2}:\d{2})/);
  return m ? m[1] : "";
}

/** 單筆報告 → 日誌／報告卡 entry（含 withdrawn、已傳送、客人已讀） */
function mapReportToLogEntry(r, today) {
  const media = reportRowMedia(r);
  const time = reportCreatedTimeLabel(r.created_at);
  return {
    id: r.id,
    dateLabel: dayLabel(localDay(r.created_at), today),
    withdrawn: isReportWithdrawn(r),
    guestRead: Boolean(text(r.read_at)),
    footerTime: time ? `${time} 已傳送` : "已傳送",
    photoCount: media.length,
    media,
    caption: text(r.message),
    body: text(r.message) ? `「${text(r.message)}」` : "",
    sortAt: Date.parse(text(r.created_at).replace(" ", "T")) || 0,
  };
}

/** 報告卡「展開」左側：收起區間日期 + 份數（例：9月27日 – 9月28日 · 2 份） */
export function reportsCollapsedFooterLabel(entries) {
  const list = (entries ?? []).filter(Boolean);
  if (!list.length) return "";
  const rows = list
    .map((e) => {
      const m = String(e.dateLabel ?? "").match(/(\d{1,2})月(\d{1,2})日/);
      const short = m ? `${Number(m[1])}月${Number(m[2])}日` : "";
      const ms = Number(e.sortAt) || 0;
      return short ? { ms, short } : null;
    })
    .filter(Boolean);
  if (!rows.length) return `${list.length} 份`;
  rows.sort((a, b) => (a.ms !== b.ms ? a.ms - b.ms : a.short.localeCompare(b.short, "zh-Hant")));
  const first = rows[0].short;
  const last = rows[rows.length - 1].short;
  const range = first === last ? first : `${first} – ${last}`;
  return `${range} · ${list.length} 份`;
}

/** 已完成訂單報告列表（最新在上） */
export function reportsToEntries(reports) {
  const today = localDay(new Date().toISOString());
  return [...(reports ?? [])]
    .sort((a, b) => {
      const ta = Date.parse(text(a.created_at).replace(" ", "T")) || 0;
      const tb = Date.parse(text(b.created_at).replace(" ", "T")) || 0;
      return tb - ta;
    })
    .map((r) => mapReportToLogEntry(r, today));
}

/** 寄宿進行中「每日相片日誌」（每筆報告一列，最新在上） */
export function reportsToDailyEntries(reports) {
  return reportsToEntries(reports);
}

/** 報告區塊標題（設計：「每日相片日誌 · 4 份」／「已發送報告」） */
export function reportsSectionTitle(kind, count) {
  const n = Number(count) || 0;
  if (n <= 0) return "";
  if (kind === "boarding") return `每日相片日誌 · ${n} 份`;
  if (n === 1) return "已發送報告";
  return `已發送報告 · ${n} 份`;
}

/** 寄宿詳情頁「每日相片日誌」列表（待更新 + 各筆報告） */
export function boardingDailyLogs(
  reports,
  { pendingToday = false, loading = false, detail = null } = {},
) {
  /* 多晚寄宿／過夜：按 detail.nights[] 每晚一列（最新一晚在上）；該晚可上傳而未有日誌就顯示「待更新」 */
  const nightList =
    detail && typeof detail === "object" && Array.isArray(detail.nights) ? detail.nights : [];
  if (nightList.length > 0) {
    const today = localDay(new Date().toISOString());
    const rows = nightList
      .filter((n) => n && typeof n === "object")
      .map((n) => ({
        orderId: n.order_id,
        day: text(n.service_date).replaceAll("/", "-").slice(0, 10),
        isToday: n.is_today === true || n.is_today === 1,
        canLog: n.can_log === true || n.can_log === 1,
        list: (Array.isArray(n.reports) ? n.reports : [])
          .filter((r) => !isReportWithdrawn(r))
          .sort((a, b) => (Date.parse(text(a.created_at).replace(" ", "T")) || 0) - (Date.parse(text(b.created_at).replace(" ", "T")) || 0)),
      }))
      .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
    const out = [];
    for (const row of rows) {
      const label = dayLabel(row.day, row.isToday ? row.day : today);
      if (row.list.length === 0) {
        if (row.canLog && !loading) {
          out.push({ dateLabel: label, badge: "待更新", pending: true, logOrderId: row.orderId });
        }
        continue;
      }
      const last = row.list[row.list.length - 1];
      const time = reportCreatedTimeLabel(last.created_at);
      out.push({
        id: row.orderId,
        dateLabel: label,
        badge: `已更新 ${row.list.length} 次`,
        media: row.list.flatMap((r) => reportRowMedia(r)),
        body: row.list
          .map((r) => text(r.message))
          .filter(Boolean)
          .map((m) => `「${m}」`)
          .join("\n"),
        guestRead: row.list.every((r) => Boolean(text(r.read_at))),
        footerTime: time ? `${time} 已傳送` : "已傳送",
        reportCount: row.list.length,
      });
    }
    return out;
  }
  const today = localDay(new Date().toISOString());
  /* v1.13 detail.nights[]：今日那一晚自己上傳的日誌；沒有 nights 時按 created_at 判斷 */
  const nights =
    detail && typeof detail === "object" && Array.isArray(detail.nights) ? detail.nights : null;
  const todayNight = nights?.find(
    (n) => n && (n.is_today === true || n.is_today === 1 || text(n.service_date).replaceAll("/", "-").slice(0, 10) === today),
  );
  const updatedToday = todayNight
    ? (Array.isArray(todayNight.reports) ? todayNight.reports : []).some((r) => !isReportWithdrawn(r))
    : (reports ?? []).some(
        (r) => !isReportWithdrawn(r) && localDay(r.created_at) === today,
      );
  /* v1.13 detail.log_due：有就跟它（與紅卡提示一致），否則沿用上面的判斷 */
  const logDue = detailFlag(detail?.log_due);
  const pending = logDue ?? !updatedToday;
  const logs = [];
  if (pendingToday && !loading && pending) {
    logs.push({ dateLabel: dayLabel(today, today), badge: "待更新", pending: true });
  }
  logs.push(...reportsToDailyEntries(reports));
  return logs;
}

/* ── 單張訂單詳情（v1.11 retrieve_third_party_order_detail）→ 現有詳情頁資料 ── */

/** API 布林欄位 → true／false；缺少或無法判斷時為 null */
function detailFlag(value) {
  if (value === true || value === 1 || value === "1" || value === "true") return true;
  if (value === false || value === 0 || value === "0" || value === "false") return false;
  return null;
}

/**
 * 詳情接口資料轉成現有 mapper 認得的形狀（我的訂單 orders[] 或訂單池 order_groups[]），畫面不變。
 * @param {object} d retrieve_third_party_order_detail 的 data
 * @param {object | null} [cached] 列表快取的原始資料（補上詳情沒有的欄位，例如池卡片的 order_ids）
 */
export function orderDetailToView(d, cached = null) {
  const base = cached && typeof cached === "object" ? cached : {};
  const groupOrders = Array.isArray(d.group?.orders) ? d.group.orders : [];
  const raw = {
    ...base,
    ...d,
    end_date: d.group?.end_date ?? base.end_date,
    unit_label: d.group?.unit_label ?? base.unit_label,
  };
  if (d.is_assigned === true || d.is_assigned === 1 || d.is_assigned === "1") {
    if (text(d.status_name) === "已完成") raw.status = 4;
    const order = mapMyOrder(raw, base.tab ?? "today");
    return {
      orderId: String(d.order_id),
      phase: order.status === "done" ? "completed" : "assigned",
      order,
    };
  }
  const group = {
    ...raw,
    first_order_id: d.order_id,
    order_ids:
      Array.isArray(base.order_ids) && base.order_ids.length
        ? base.order_ids
        : groupOrders.length
        ? groupOrders.map((o) => o.order_id)
        : [d.order_id],
    total_fees: d.fees ?? base.total_fees,
    total_income: d.income ?? base.total_income,
    quote_count: d.quote_count ?? base.quote_count,
    quote_limit: d.quote_limit ?? base.quote_limit,
  };
  const model = poolDetailModel(group);
  /* 詳情接口的 can_accept（寵物）／can_quote（維修）：true／false；沒有此欄（列表資料）為 null */
  model.canAccept = detailFlag(d.can_accept);
  model.canQuote = detailFlag(d.can_quote);
  const layout =
    Number(group.service) === 1
      ? "repair"
      : model.card.kind === "boarding"
      ? "boarding"
      : "pet";
  return { orderId: String(d.order_id), phase: "pool", layout, model, group };
}
