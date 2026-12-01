import { frame } from "@/library/frame";
import { StaticOrderLog } from "@/components/StaticOrderId";

export const metadata = { title: "今日日誌" };

/** App 靜態打包用；真實 id 仍由網址讀取。 */
export function generateStaticParams() {
  return [{ id: "_" }];
}

export default function Page({ params }) {
  return frame("今日日誌", undefined, "載入日誌…", <Body params={params} />);
}

async function Body({ params }) {
  const { id } = await params;
  return <StaticOrderLog paramId={id} />;
}
