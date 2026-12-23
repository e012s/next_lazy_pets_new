import { frame } from "@/library/frame";
import { StaticOrderReport } from "@/components/StaticOrderId";

export const metadata = { title: "提交報告" };

/** `/orders/report/?id=`（補充說明加 `&supplement=1`）：真實 id 由網址 query 讀取。 */
export default function Page() {
  return frame("今日服務", undefined, "載入報告…", <StaticOrderReport />);
}
