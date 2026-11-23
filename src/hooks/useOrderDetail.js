"use client";

import { useEffect, useState } from "react";
import { fetchOrderDetail } from "@/service/orders/orderDetailApi";

/**
 * @param {string | undefined} orderId
 */
export function useOrderDetail(orderId) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(Boolean(orderId));
  const [error, setError] = useState("");

  useEffect(() => {
    const id = String(orderId ?? "").trim();
    if (!id) {
      setResult({ status: false, message: "無效訂單" });
      setLoading(false);
      setError("");
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError("");

    fetchOrderDetail(id)
      .then((res) => {
        if (cancelled) return;
        setResult(res);
        setError(res?.status === true ? "" : res?.message ?? "載入失敗");
      })
      .catch(() => {
        if (cancelled) return;
        setResult({ status: false, message: "載入失敗" });
        setError("載入失敗");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [orderId]);

  return {
    loading,
    error,
    data: result?.status === true ? result.data : null,
    result,
  };
}