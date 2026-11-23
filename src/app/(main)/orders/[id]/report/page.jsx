import { OrderReportScreen } from "@/pages/orders/OrderReport";
import { frame } from "@/library/frame";

export const metadata = { title: "提交報告" };

export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export default function Page({ params }) {
  return frame("今日服務", undefined, "載入報告…", <Body params={params} />);
}

/** 訂單資料在 client 由我的訂單 API 載入；找不到時 OrderReport 會顯示訊息。 */
async function Body({ params }) {
  const { id } = await params;
  return <OrderReportScreen id={id} />;
}
