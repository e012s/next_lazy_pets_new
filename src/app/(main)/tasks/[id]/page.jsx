import RedirectToOrderDetails from "@/components/RedirectToOrderDetails";

/** App 靜態打包用；真實 id 仍由網址讀取。 */
export function generateStaticParams() {
  return [{ id: "_" }];
}

/** Legacy find-task pet URL → unified detail. */
export default function Page() {
  return <RedirectToOrderDetails />;
}