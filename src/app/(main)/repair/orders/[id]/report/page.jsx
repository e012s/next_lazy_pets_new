import { RedirectToOrderReport } from "@/components/RedirectToOrderDetails";

export const metadata = { title: "提交報告" };

/** App 靜態打包用；真實 id 仍由網址讀取。 */
export function generateStaticParams() {
  return [{ id: "_" }];
}

export default function Page() {
  return <RedirectToOrderReport />;
}
