import RedirectToOrderDetails from "@/components/RedirectToOrderDetails";

export const metadata = { title: "訂單詳情" };

/** App 靜態打包用；真實 id 仍由網址讀取。 */
export function generateStaticParams() {
  return [{ id: "_" }];
}

/** Legacy my-orders detail → unified route (map/report stay under `/orders/…`). */
export default function Page() {
  return <RedirectToOrderDetails back="/orders" />;
}
