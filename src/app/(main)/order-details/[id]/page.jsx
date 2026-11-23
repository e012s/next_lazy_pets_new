import OrderDetailPage from "./OrderDetailPage";
import { frame } from "@/library/frame";

export const metadata = { title: "訂單詳情" };

export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export default function Page({ params }) {
  return frame("訂單詳情", "/find", "載入訂單…", <Body params={params} />);
}

async function Body({ params }) {
  const { id } = await params;
  return <OrderDetailPage orderId={id} />;
}