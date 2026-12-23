"use client";

import { Suspense, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { navigate } from "@/library/navigation";
import { orderDetailPath, orderReportPath, routeParamId } from "@/services/functionService";

function useResolvedOrderId() {
  const params = useParams();
  const searchParams = useSearchParams();
  return { id: routeParamId(searchParams.get("id"), params?.id), searchParams };
}

/** Legacy `/tasks/[id]` and `/repair/[id]` → unified order detail (static-export safe). */
export default function RedirectToOrderDetails() {
  return (
    <Suspense fallback={null}>
      <RedirectToOrderDetailsInner />
    </Suspense>
  );
}

function RedirectToOrderDetailsInner() {
  const { id } = useResolvedOrderId();

  useEffect(() => {
    if (!id) return;
    navigate(orderDetailPath(id), "replace");
  }, [id]);

  return null;
}

/** Legacy `/repair/orders/[id]/report` → `/orders/report/?id=`. */
export function RedirectToOrderReport() {
  return (
    <Suspense fallback={null}>
      <RedirectToOrderReportInner />
    </Suspense>
  );
}

function RedirectToOrderReportInner() {
  const { id } = useResolvedOrderId();

  useEffect(() => {
    if (!id) return;
    navigate(orderReportPath(id), "replace");
  }, [id]);

  return null;
}
