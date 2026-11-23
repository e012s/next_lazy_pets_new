import { redirect } from "next/navigation";
import { orderDetailPath } from "@/services/functionService";

export const metadata = { title: "訂單詳情" };

export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

/** Legacy my-orders detail → unified route (map/report stay under `/orders/…`). */
export default async function Page({ params }) {
  const { id } = await params;
  redirect(orderDetailPath(id, { back: "/orders" }));
}