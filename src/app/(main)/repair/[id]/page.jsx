import RedirectToOrderDetails from "@/components/RedirectToOrderDetails";

export function generateStaticParams() {
  return [{ id: "_" }];
}

export default function Page() {
  return <RedirectToOrderDetails />;
}