"use client";


import { useEffect, useMemo, useState } from "react";
import { Screen } from "@/components/Screen";
import { ContactGuestLink } from "@/components/ContactGuestLink";
import { useNeedsRegistration } from "@/components/RegisteredData";
import { iconSrc } from "@/icons/sources";
import { useWallet, walletMoney } from "@/hooks/useWallet";
import { homeExpert } from "@/services/mock/home";
import {
  retrieve_third_party_income,
  retrieve_third_party_main_page,
} from "@/actions/Authenticate";
import { mapMyOrder } from "@/services/orders";
import { useSession } from "@/context/SessionContext";
import { useOrderServiceLive } from "@/hooks/useOrders";
import { navigate } from "@/library/navigation";
import { orderDetailPath, orderLogPath } from "@/services/functionService";
import { primeSessionCache } from "@/context/SessionContext";
import { logout } from "@/actions/Authenticate";
import { BottomNav } from "@/components/BottomNav";
import ConfirmDialog from "@/components/ConfirmDialog";
import { ServiceIcon } from "@/components/orders/ServiceIcon";

const NEARBY_NEW_TASKS = 12;

function greetingForHour(hour) {
  if (hour < 12) return "早晨";
  if (hour < 18) return "午安";
  return "晚安";
}

function PendingIcon({ serviceIcon }) {
  return (
    <ServiceIcon src={serviceIcon} alt="" aria-hidden className="block object-contain" />
  );
}

function KindIcon({ kind, serviceIcon }) {
  if (kind === "ac") {
    return (
      <ServiceIcon
        src={serviceIcon}
        alt=""
        aria-hidden
        className="inline-block size-12 shrink-0 object-contain"
      />
    );
  }
  if (kind === "boarding") {
    return (
      <ServiceIcon
        src={serviceIcon}
        alt=""
        aria-hidden
        className="inline-block size-12 shrink-0 object-contain"
      />
    );
  }
  if (kind === "groom") {
    return (
      <ServiceIcon
        src={serviceIcon}
        alt=""
        aria-hidden
        className="inline-block size-12 shrink-0 object-contain"
      />
    );
  }
  return (
    <ServiceIcon
      src={serviceIcon}
      alt=""
      aria-hidden
      className="inline-block size-12 shrink-0 object-contain"
    />
  );
}

function toAmount(value) {
  const n = Number(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

const pad2 = (n) => String(n).padStart(2, "0");

/** main_page upcoming[]（欄位同我的訂單）→ 主頁「即將服務」卡片 */
function homeUpcomingFromMain(list) {
  const now = new Date();
  const today = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  return (Array.isArray(list) ? list : []).map((o) => {
    const m = mapMyOrder(o, "upcoming");
    const date = String(o.service_date ?? "").trim().replaceAll("/", "-");
    const weekday = String(o.service_day ?? "").trim();
    let time = m.schedule.startsWith(date) && date ? m.schedule.slice(date.length).trim() : m.schedule;
    /* schedule 已含 service_day，前面又會加「今日／星期X」，避免重複 */
    if (weekday && time.startsWith(weekday)) time = time.slice(weekday.length).trim();
    const day = date === today ? "今日" : String(o.service_day ?? "").trim() || date;
    return {
      id: m.id,
      orderId: m.id,
      status: m.status,
      kind: m.kind,
      serviceIcon: m.serviceIcon ?? null,
      schedule: [day, time].filter(Boolean).join(" "),
      badge: m.badge,
      title: m.title,
      subtitle: [m.subtitle, m.code].filter(Boolean).join(" · "),
      place: m.place,
      contactPhone: m.contactPhone,
      detailLabel: "查看訂單詳情",
      serviceStartedAtMs: m.serviceStartedAtMs,
    };
  });
}

/** main_page pending[]（目前只有 daily_log）→ 主頁「待處理」列 */
function homePendingFromMain(list) {
  return (Array.isArray(list) ? list : []).map((p, i) => ({
    id: `${p.type ?? "pending"}-${p.order_id ?? i}`,
    orderId: String(p.order_id ?? ""),
    icon: "log",
    serviceIcon: String(p.service_icon ?? "").trim() || null,
    title: String(p.title ?? "").trim() || "今日日誌未更新",
    detail: [p.group_title, p.pet_name].map((v) => String(v ?? "").trim()).filter(Boolean).join(" · "),
    /* v1.13 pending[].is_read：false 顯示紅點 */
    unread: p.is_read === false || p.is_read === 0 || p.is_read === "0",
    type: String(p.type ?? "daily_log"),
  }));
}

function money(n) {
  return `$${Number(n).toLocaleString("en-US")}`;
}

function StatusCard({
  greeting,
  displayName,
  statusLine,
  accepting,
  onToggleAccepting,
  monthIncome,
  pending,
  balance,
}) {
  return (
    <section className="rounded-xl bg-brand p-4 text-white shadow-[0_6px_16px_rgba(0,145,178,0.22)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[14px] font-normal leading-5 text-white/90">
            {greeting}，{displayName}
          </h2>
          <p className="mt-1 text-[22px] font-bold leading-7 tracking-tight">{statusLine}</p>
        </div>
        <button
          type="button"
          onClick={onToggleAccepting}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-brand ring-1 ring-white/25"
          aria-pressed={accepting}
        >
          <span
            className={`size-2 rounded-full${accepting ? " bg-[#22c55e]" : " bg-[#ffb4b4]"}`}
          />
          {accepting ? "接單中" : "暫停接單"}
        </button>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/20 pt-3">
        <div>
          <p className="text-[11px] text-white/75">本月收入</p>
          <p className="mt-0.5 text-[16px] font-semibold tracking-tight">{money(monthIncome)}</p>
        </div>
        <div>
          <p className="text-[11px] text-white/75">待完成</p>
          <p className="mt-0.5 text-[16px] font-semibold tracking-tight">{money(pending)}</p>
        </div>
        <div>
          <p className="text-[11px] text-white/75">儲值金</p>
          <p className="mt-0.5 text-[16px] font-semibold tracking-tight">{walletMoney(balance)}</p>
        </div>
      </div>
    </section>
  );
}

function EmptyUpcoming({ nearbyCount, onFindTasks }) {

  return (
    <section>
      <h3 className="mb-2 text-[15px] font-medium">即將服務</h3>
      <div className="rounded-xl border border-[#e8ecef] bg-white px-5 py-8 text-center shadow-[0_8px_24px_rgba(77,82,87,0.04)]">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#e7f7fb]">
          <img
            src="/icons/order-detail/calendar_blue.svg"
            alt=""
            aria-hidden
            className="inline-block size-7 object-contain"
          />
        </div>
        <p className="mt-4 text-[15px] font-medium">暫時未有即將嘅服務</p>
        <p className="mt-1 text-[13px] text-muted">
          附近有 {nearbyCount} 個新任務等緊你接
        </p>
        <button
          type="button"
          onClick={onFindTasks}
          className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand px-4 text-title font-medium text-white transition active:bg-brand-active"
        >
          去尋找任務
        </button>
      </div>
    </section>
  );
}

function RegisterPromptSheet({ open, onRegister, onLogout }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center px-5">
      <div className="absolute inset-0 bg-[#102028]/40" aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-register-title"
        className="relative z-10 w-full max-w-[22rem] rounded-2xl bg-white p-5 shadow-xl"
      >
        <p className="text-xs text-muted">專家註冊</p>
        <h2 id="home-register-title" className="mt-1 text-lg font-medium">
          完成註冊後即可接單
        </h2>
        <p className="mt-2 text-sm leading-5 text-muted">
          你已登入，但尚未完成專家註冊。完成後就可以查看訂單、接新任務同收取收入。
        </p>
        <button
          type="button"
          className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand px-4 text-title font-medium text-white transition active:bg-brand-active"
          onClick={onRegister}
        >
          去註冊
        </button>
        <button
          type="button"
          className="mt-3 inline-flex h-11 w-full items-center justify-center rounded-xl border border-[#dfe3e6] bg-white px-4 text-title font-medium transition active:bg-[#f3f5f7]"
          onClick={onLogout}
        >
          登出
        </button>
      </div>
    </div>
  );
}

export default function HomeScreen() {
  const needsRegistration = useNeedsRegistration();
  const [accepting, setAccepting] = useState(homeExpert.acceptingOrders);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const walletAvailable = useWallet().data?.available ?? 0;
  const session = useSession();
  const { apply: applyService } = useOrderServiceLive();
  /* 名稱：retrieve_third_party_user_profile 的 user.name（session.profile） */
  const displayName = String(session?.profile?.name ?? "").trim();
  const [income, setIncome] = useState(null);
  const [main, setMain] = useState(null);
  const [mainLoaded, setMainLoaded] = useState(false);

  useEffect(() => {
    if (needsRegistration) return undefined;
    let cancelled = false;
    /* 本月收入／待完成：retrieve_third_party_income 的 completed_amount、pending_amount（預設當月） */
    retrieve_third_party_income().then((res) => {
      if (!cancelled && res?.status === true && res.data) setIncome(res.data);
    });
    /* 下一單、即將服務、待處理：retrieve_third_party_main_page */
    retrieve_third_party_main_page().then((res) => {
      if (cancelled) return;
      if (res?.status === true && res.data) setMain(res.data);
      setMainLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [needsRegistration]);

  const upcoming = useMemo(() => homeUpcomingFromMain(main?.upcoming), [main]);
  const pendingItems = useMemo(() => homePendingFromMain(main?.pending), [main]);

  useEffect(() => {
    if (!needsRegistration) return undefined;
    const id = window.setTimeout(() => setRegisterOpen(true), 350);
    return () => window.clearTimeout(id);
  }, [needsRegistration]);

  const greeting = useMemo(() => greetingForHour(new Date().getHours()), []);
  const next = main?.next_order;
  const nextShort = next
    ? [
        String(next.service_date ?? "").trim().replaceAll("/", "-") ===
        `${new Date().getFullYear()}-${pad2(new Date().getMonth() + 1)}-${pad2(new Date().getDate())}`
          ? "今日"
          : next.service_day,
        String(next.service_time ?? "").slice(0, 5),
      ].map((v) => String(v ?? "").trim()).filter(Boolean).join(" ") || "暫無"
    : "暫無";

  return (
    <Screen
      title="主頁"
      hideBack
      bottomNav={<BottomNav active="home" />}
    >
      <div className="space-y-5 px-[15px] pb-8 pt-4">
        {needsRegistration ? (
          <>
            <StatusCard
              greeting={greeting}
              displayName={displayName}
              statusLine="暫時未有服務"
              accepting={accepting}
              onToggleAccepting={() => setAccepting((v) => !v)}
              monthIncome={0}
              pending={0}
              balance={walletAvailable}
            />
            <EmptyUpcoming
              nearbyCount={NEARBY_NEW_TASKS}
              onFindTasks={() => navigate("/find")}
            />
          </>
        ) : (
          <>
            <StatusCard
              greeting={greeting}
              displayName={displayName}
              statusLine={`下一單：${nextShort}`}
              accepting={accepting}
              onToggleAccepting={() => setAccepting((v) => !v)}
              monthIncome={toAmount(income?.completed_amount)}
              pending={toAmount(income?.pending_amount)}
              balance={walletAvailable}
            />

            {mainLoaded && pendingItems.length === 0 ? null : (
            <section>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="text-[16px] font-bold">
                  待處理 · {main?.pending_total ?? pendingItems.length}
                </h3>
                <button
                  type="button"
                  onClick={() => navigate("/orders")}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-brand"
                >
                  <span>全部 ({main?.pending_total ?? pendingItems.length})</span>
                  <i className="f7-icons size-4 shrink-0 font-bold" aria-hidden>
                    chevron_right
                  </i>
                </button>
              </div>
              <div className="overflow-hidden rounded-xl border border-[#dfe3e6] bg-white">
                {pendingItems.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.type === "daily_log" ? orderLogPath(item.orderId) : orderDetailPath(item.orderId))}
                    className={`flex w-full items-center gap-3 px-3 py-3 text-left${index > 0 ? " border-t border-[#eef1f4]" : ""}`}
                  >
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full">
                      <PendingIcon serviceIcon={item.serviceIcon} />
                    </span>
                    <span className="min-w-0 flex-1 py-0.5">
                      <span className="block truncate text-[15px] font-bold leading-5">
                        {item.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[12px] leading-4 text-muted">
                        {item.detail}
                      </span>
                    </span>
                    <span className="inline-flex w-8 shrink-0 items-center justify-end gap-1.5">
                      {item.unread ? (
                        <span className="size-2 rounded-full bg-[#d95959]" aria-hidden />
                      ) : (
                        <span className="size-2 shrink-0" aria-hidden />
                      )}
                      <img src={iconSrc["chevron"]} aria-hidden className="inline-block size-3.5 shrink-0 object-contain" />
                    </span>
                  </button>
                ))}
              </div>
            </section>
            )}

            <section>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="text-[16px] font-bold">即將服務</h3>
                <button
                  type="button"
                  onClick={() => navigate("/orders")}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-brand"
                >
                  <span>全部訂單 ({main?.upcoming_total ?? upcoming.length})</span>
                  <i className="f7-icons size-4 shrink-0 font-bold" aria-hidden>
                    chevron_right
                  </i>
                </button>
              </div>
              {mainLoaded && upcoming.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#797979]">暫時未有訂單</p>
              ) : (
              <div className="space-y-3">
                {upcoming.map((item) => {
                  const order = applyService(item);
                  const live = order.status === "in_progress";
                  return (
                    <article
                      key={order.id}
                      className={`rounded-xl bg-white p-3.5${live ? " border-2 border-brand" : " border border-[#dfe3e6]"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-[15px] font-bold text-brand">
                          <img src={iconSrc["order-clock"]} alt="" aria-hidden className="inline-block size-4 object-contain" />
                          {order.schedule}
                        </p>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] font-medium${live
                            ? " bg-[#dff3f8] text-brand"
                            : " border border-[#C6CCD2] bg-white"}`}
                        >
                          {order.badge}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center gap-3">
                        <KindIcon kind={order.kind} serviceIcon={order.serviceIcon} />
                        <div className="min-w-0 flex-1">
                          <h4 className="text-[17px] font-bold leading-6">
                            {order.title}
                          </h4>
                          <p className="text-[12px] text-muted">{order.subtitle}</p>
                        </div>
                      </div>
                      <p className="mt-3 flex items-center gap-1.5 border-t border-[#eef1f4] pt-3 text-[13px]">
                        <img src={iconSrc["order-location"]} alt="" aria-hidden className="inline-block size-4 object-contain" />
                        <span className="truncate">{order.place}</span>
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <ContactGuestLink
                          orderId={order.orderId}
                          phoneNumber={order.contactPhone}
                          className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-brand bg-white px-3 text-[14px] font-medium text-brand transition active:bg-brand-outline-active"
                        />
                        <button
                          type="button"
                          className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-brand px-3 text-[14px] font-medium text-white transition active:bg-brand-active"
                          onClick={() => navigate(orderDetailPath(order.orderId))}
                        >
                          {order.detailLabel}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
              )}
            </section>
          </>
        )}
      </div>

      <RegisterPromptSheet
        open={needsRegistration && registerOpen}
        onRegister={() => {
          setRegisterOpen(false);
          navigate("/apply/role");
        }}
        onLogout={() => setLogoutConfirmOpen(true)}
      />

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="確定要登出？"
        confirmLabel="確定登出"
        busy={loggingOut}
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={async () => {
          if (loggingOut) return;
          setLoggingOut(true);
          try {
            await logout();
          } catch (err) {
            setLoggingOut(false);
            throw err;
          }
          primeSessionCache({ authenticated: false });
          setRegisterOpen(false);
          navigate("/login", "replace");
        }}
      />

    </Screen>
  );
}
