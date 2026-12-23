import OrderDetailPage from "./OrderDetailPage";
import { frame } from "@/library/frame";

export const metadata = { title: "訂單詳情" };

export default function Page() {
  return frame("訂單詳情", "/find", "載入訂單…", <OrderDetailPage />);
}
