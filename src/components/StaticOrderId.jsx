"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Screen } from "@/components/Screen";
import OrderMap from "@/pages/orders/OrderMap";
import { OrderDailyLogScreen } from "@/pages/orders/OrderDailyLog";
import { OrderReportScreen } from "@/pages/orders/OrderReport";
import { orderDetailPath, routeParamId } from "@/services/functionService";

function useRouteOrderId(paramId) {
  const params = useParams();
  const searchParams = useSearchParams();
  return routeParamId(searchParams.get("id"), paramId ?? params?.id);
}

function RouteIdInner({ paramId, children }) {
  const id = useRouteOrderId(paramId);
  return children(id);
}

function withRouteId(paramId, render, fallback = null) {
  return (
    <Suspense fallback={fallback}>
      <RouteIdInner paramId={paramId}>{render}</RouteIdInner>
    </Suspense>
  );
}

export function StaticOrderMap({ paramId }) {
  return withRouteId(paramId, (id) => (
    <Screen title="地圖" backHref={orderDetailPath(id, { back: "/orders" })}>
      <OrderMap id={id} />
    </Screen>
  ));
}

export function StaticOrderLog({ paramId }) {
  return withRouteId(paramId, (id) => <OrderDailyLogScreen id={id} />);
}

export function StaticOrderReport({ paramId }) {
  return withRouteId(paramId, (id) => <OrderReportScreen id={id} />);
}
