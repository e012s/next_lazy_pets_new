import { Screen } from "@/components/Screen";
import OrderMap from "@/pages/orders/OrderMap";
import { frame } from "@/library/frame";

export const metadata = { title: "地圖" };

export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export default function Page({ params }) {
  return frame("地圖", "/orders", "載入地圖…", <Body params={params} />);
}

async function Body({ params }) {
  const { id } = await params;
  return (
    <Screen title="地圖" backHref={`/order-details/${id}?back=${encodeURIComponent("/orders")}`}>
      <OrderMap id={id} />
    </Screen>
  );
}
