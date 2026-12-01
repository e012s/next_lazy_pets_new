import OrderDetailPage from "./OrderDetailPage";
import { frame } from "@/library/frame";

export const metadata = { title: "訂單詳情" };

/** App 靜態打包用；真實 id 仍由網址讀取。 */
export function generateStaticParams() {
  return [{ id: "_" }];
}

export default function Page({ params }) {
  return frame("訂單詳情", "/find", "載入訂單…", <Body params={params} />);
}

async function Body({ params }) {
  const { id } = await params;
  return <OrderDetailPage orderId={id} />;
}