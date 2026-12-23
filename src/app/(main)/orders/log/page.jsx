import { frame } from "@/library/frame";
import { StaticOrderLog } from "@/components/StaticOrderId";

export const metadata = { title: "今日日誌" };

/** `/orders/log/?id=`：真實 id 由網址 query 讀取（StaticOrderLog 已用 Suspense 包住 useSearchParams）。 */
export default function Page() {
  return frame("今日日誌", undefined, "載入日誌…", <StaticOrderLog />);
}
