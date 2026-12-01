import { frame } from "@/library/frame";
import { StaticOrderMap } from "@/components/StaticOrderId";

export const metadata = { title: "地圖" };

/** App 靜態打包用；真實 id 仍由網址讀取。 */
export function generateStaticParams() {
  return [{ id: "_" }];
}

export default function Page({ params }) {
  return frame("地圖", "/orders", "載入地圖…", <Body params={params} />);
}

async function Body({ params }) {
  const { id } = await params;
  return <StaticOrderMap paramId={id} />;
}
