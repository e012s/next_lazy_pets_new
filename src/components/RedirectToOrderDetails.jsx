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
export default function RedirectToOrderDetails({ back } = {}) {
  return (
    <Suspense fallback={null}>
      <RedirectToOrderDetailsInner back={back} />
    </Suspense>
  );
}

function RedirectToOrderDetailsInner({ back } = {}) {
  const { id, searchParams } = useResolvedOrderId();

  useEffect(() => {
    if (!id) return;
    navigate(orderDetailPath(id, { back: searchParams.get("back") || back }), "replace");
  }, [id, searchParams, back]);

  return null;
}

/** Legacy `/repair/orders/[id]/report` → `/orders/_/report/?id=`. */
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
