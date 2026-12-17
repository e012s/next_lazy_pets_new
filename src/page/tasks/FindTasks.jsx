"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { InfiniteScrollSentinel } from "@/components/InfiniteScrollSentinel";
import { PageLoading } from "@/components/Loading";
import { usePathname } from "next/navigation";
import { BalanceBar } from "@/components/BalanceBar";
import { FindTaskCard } from "@/components/findTasks/FindTaskCard";
import { ServiceChips } from "@/components/ServiceChips";
import { ServiceGatePrompt } from "@/components/ServiceGatePrompt";
import { ShellNotice } from "@/components/ShellNotice";
import { RegisteredData } from "@/components/RegisteredData";
import { QUOTE_SUBMITTED_EVENT } from "@/components/repair/RepairQuoteBottomSheet";
import { rememberPoolGroups } from "@/hooks/useOrders";
import { retrieve_third_party_new_orders } from "@/actions/Authenticate";
import {
  mapPetOrderGroupToTask,
  mapRepairOrderGroupToJob,
} from "@/services/orders";
import { useThirdPartyGlobal } from "@/context/ThirdPartyGlobalContext";
import { serviceTabIdsFromGlobal, skillIdFromGlobal } from "@/library/serviceSkills";

const petNotice = "寵物任務為固定價，接單不扣儲值金，先到先得";

const emptyPool = () => ({
  items: [],
  serviceOpen: true,
  message: "",
  page: 1,
  lastPage: 1,
  loading: false,
  error: "",
});

/**
 * @param {{ status?: boolean; message?: string; data?: object }} res
 * @param {(group: object) => object} mapItem
 */
function nextPoolFromResponse(res, mapItem, append, prev) {
  if (res?.status !== true) {
    return {
      ...prev,
      loading: false,
      error: res?.message ?? "載入失敗",
    };
  }
  const data = res.data ?? {};
  const groups = Array.isArray(data.order_groups) ? data.order_groups : [];
  const mapped = groups.map(mapItem);
  const pagination = data.pagination ?? {};
  const serviceOpen = data.service !== false;
  const message = serviceOpen ? "" : String(res.message ?? "您尚未開啟此服務");

  return {
    items: append ? [...prev.items, ...mapped] : mapped,
    serviceOpen,
    message,
    page: Number(pagination.current_page ?? prev.page) || 1,
    lastPage: Number(pagination.last_page ?? 1) || 1,
    loading: false,
    error: "",
  };
}

export default function FindTasks({ initialTab = "all" }) {
  const pathname = usePathname();
  const { global } = useThirdPartyGlobal();
  const [tab, setTab] = useState(initialTab);
  const [repairPool, setRepairPool] = useState(emptyPool);
  const [petPool, setPetPool] = useState(emptyPool);
  const repairFetchLock = useRef(false);
  const petFetchLock = useRef(false);

  /* Re-sync the tab when the route changes (adjusted during render, not in an effect). */
  const routeKey = `${pathname}|${initialTab}`;
  const [prevRouteKey, setPrevRouteKey] = useState(routeKey);
  if (prevRouteKey !== routeKey) {
    setPrevRouteKey(routeKey);
    setTab(initialTab);
  }

  const enabledTabs = useMemo(() => serviceTabIdsFromGlobal(global), [global]);
  const showRepair =
    tab === "repair" || (tab === "all" && enabledTabs.includes("repair"));
  const showPet = tab === "pet" || (tab === "all" && enabledTabs.includes("pet"));

  const loadPool = useCallback(
    async (kind, page, { append = false } = {}) => {
      const isRepair = kind === "repair";
      const lock = isRepair ? repairFetchLock : petFetchLock;
      const setPool = isRepair ? setRepairPool : setPetPool;
      const mapItem = isRepair ? mapRepairOrderGroupToJob : mapPetOrderGroupToTask;
      const service = skillIdFromGlobal(global, kind);
      if (lock.current || service == null) return;
      lock.current = true;
      setPool((prev) => ({ ...prev, loading: true, error: append ? prev.error : "" }));
      try {
        const res = await retrieve_third_party_new_orders({ service, page });
        if (res?.status === true) rememberPoolGroups(res.data?.order_groups);
        setPool((prev) => nextPoolFromResponse(res, mapItem, append, { ...prev, page }));
      } finally {
        lock.current = false;
      }
    },
    [global],
  );

  const loadMore = useCallback(
    (kind) => {
      const isRepair = kind === "repair";
      const pool = isRepair ? repairPool : petPool;
      const lock = isRepair ? repairFetchLock : petFetchLock;
      if (
        lock.current ||
        pool.loading ||
        !pool.serviceOpen ||
        pool.page >= pool.lastPage
      ) {
        return;
      }
      loadPool(kind, pool.page + 1, { append: true });
    },
    [loadPool, repairPool, petPool],
  );

  /* Clear both pools when the tab changes (during render), then fetch in the effect. */
  const [poolTab, setPoolTab] = useState(tab);
  if (poolTab !== tab) {
    setPoolTab(tab);
    setRepairPool(emptyPool());
    setPetPool(emptyPool());
  }

  useEffect(() => {
    if ((tab === "all" || tab === "repair") && skillIdFromGlobal(global, "repair") != null) {
      loadPool("repair", 1);
    }
    if ((tab === "all" || tab === "pet") && skillIdFromGlobal(global, "pet") != null) {
      loadPool("pet", 1);
    }
  }, [tab, loadPool, global]);

  /* A live quote was submitted → show that card as 已報價 without refetching. */
  useEffect(() => {
    const onQuoted = (event) => {
      const id = event.detail?.id;
      setRepairPool((prev) => ({
        ...prev,
        items: prev.items.map((job) =>
          job.id === id ? { ...job, hasQuoted: true, badge: "已報價" } : job,
        ),
      }));
    };
    window.addEventListener(QUOTE_SUBMITTED_EVENT, onQuoted);
    return () => window.removeEventListener(QUOTE_SUBMITTED_EVENT, onQuoted);
  }, []);

  const repairHasMore =
    repairPool.serviceOpen && repairPool.page < repairPool.lastPage;
  const petHasMore = petPool.serviceOpen && petPool.page < petPool.lastPage;

  const repairBoot =
    showRepair && repairPool.items.length === 0 && repairPool.loading;
  const petBoot = showPet && petPool.items.length === 0 && petPool.loading;
  const initialFetchActive = repairBoot || petBoot;

  return (
    <div>
      <section className="bg-brand-soft p-5">
        <BalanceBar showTopUp={tab !== "pet"} />
        <ServiceChips current={tab} onSelect={setTab} />
      </section>
      <div className="space-y-4 px-4 pb-6 pt-4">
        <RegisteredData afterRegistered="即可查看任務。">
          <PageLoading
            busy={initialFetchActive}
            label="載入任務…"
            minHeight={false}
            className="min-h-[min(40vh,320px)]"
          >
            {showRepair ? (
              <>
                {tab === "all" ? <h2 className="px-1 text-title font-medium">維修</h2> : null}
                {repairPool.error ? (
                  <p className="rounded-2xl bg-white px-4 py-6 text-center text-body text-[#c0392b]">
                    {repairPool.error}
                  </p>
                ) : null}
                {!repairPool.serviceOpen ? (
                  <ServiceGatePrompt
                    message={repairPool.message || "您尚未開啟此服務"}
                    applyHref="/apply/repair"
                  />
                ) : repairPool.items.length === 0 && !repairPool.loading ? (
                  <p className="rounded-2xl bg-white px-4 py-10 text-center text-body font-normal text-muted">
                    暫時沒有維修任務
                  </p>
                ) : (
                  repairPool.items.map((job) => (
                    <FindTaskCard key={job.id || job.orderGroupId} mode="repair" job={job} />
                  ))
                )}
                <InfiniteScrollSentinel
                  enabled={
                    repairHasMore &&
                    repairPool.items.length > 0 &&
                    !repairPool.error
                  }
                  loading={repairPool.loading && repairPool.items.length > 0}
                  onLoadMore={() => loadMore("repair")}
                />
              </>
            ) : null}
            {showPet ? (
              <>
                {tab === "pet" ? <ShellNotice>{petNotice}</ShellNotice> : null}
                {tab === "all" ? <h2 className="px-1 text-title font-medium">寵物</h2> : null}
                {tab === "all" ? <ShellNotice>{petNotice}</ShellNotice> : null}
                {petPool.error ? (
                  <p className="rounded-2xl bg-white px-4 py-6 text-center text-body text-[#c0392b]">
                    {petPool.error}
                  </p>
                ) : null}
                {!petPool.serviceOpen ? (
                  <ServiceGatePrompt
                    message={petPool.message || "您尚未開啟此服務"}
                    applyHref="/apply/pet"
                  />
                ) : petPool.items.length === 0 && !petPool.loading ? (
                  <p className="rounded-2xl bg-white px-4 py-10 text-center text-body font-normal text-muted">
                    暫時沒有寵物任務
                  </p>
                ) : (
                  petPool.items.map((task) => (
                    <FindTaskCard
                      key={task.id || task.orderGroupId}
                      mode="pet"
                      task={task}
                      onAccepted={() => loadPool("pet", 1)}
                    />
                  ))
                )}
                <InfiniteScrollSentinel
                  enabled={
                    petHasMore && petPool.items.length > 0 && !petPool.error
                  }
                  loading={petPool.loading && petPool.items.length > 0}
                  onLoadMore={() => loadMore("pet")}
                />
              </>
            ) : null}
          </PageLoading>
        </RegisteredData>
      </div>
    </div>
  );
}