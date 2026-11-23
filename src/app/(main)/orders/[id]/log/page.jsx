import { OrderDailyLogScreen } from "@/pages/orders/OrderDailyLog";
import { frame } from "@/library/frame";

export const metadata = { title: "今日日誌" };

export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export default function Page({ params }) {
  return frame("今日日誌", undefined, "載入日誌…", <Body params={params} />);
}

async function Body({ params }) {
  const { id } = await params;
  return <OrderDailyLogScreen id={id} />;
}
