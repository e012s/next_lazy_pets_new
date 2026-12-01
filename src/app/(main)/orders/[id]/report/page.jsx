import { frame } from "@/library/frame";
import { StaticOrderReport } from "@/components/StaticOrderId";

export const metadata = { title: "提交報告" };

/** App 靜態打包用；真實 id 仍由網址讀取。 */
export function generateStaticParams() {
  return [{ id: "_" }];
}

export default function Page({ params }) {
  return frame("今日服務", undefined, "載入報告…", <Body params={params} />);
}

/** 訂單資料在 client 由我的訂單 API 載入；找不到時 OrderReport 會顯示訊息。 */
async function Body({ params }) {
  const { id } = await params;
  return <StaticOrderReport paramId={id} />;
}
