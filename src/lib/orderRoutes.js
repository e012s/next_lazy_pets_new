/** Unified order detail URL (`/order-details/:orderId`). */
export function orderDetailPath(orderId, { back } = {}) {
  const id = encodeURIComponent(String(orderId ?? "").trim());
  if (!id) return "/order-details";
  const base = `/order-details/${id}`;
  if (!back) return base;
  const q = new URLSearchParams({ back: String(back) });
  return `${base}?${q}`;
}