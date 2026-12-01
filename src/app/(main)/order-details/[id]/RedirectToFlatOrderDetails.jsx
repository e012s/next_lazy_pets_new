"use client";

import { Suspense, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { navigate } from "@/library/navigation";
import { orderDetailPath, routeParamId } from "@/services/functionService";

function RedirectInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = routeParamId(searchParams.get("id"), params?.id);
  const back = searchParams.get("back");

  useEffect(() => {
    if (!id) return;
    navigate(orderDetailPath(id, { back: back || undefined }), "replace");
  }, [id, back]);

  return null;
}

/** `/order-details/_?id=` → `/order-details/?id=` */
export default function RedirectToFlatOrderDetails() {
  return (
    <Suspense fallback={null}>
      <RedirectInner />
    </Suspense>
  );
}