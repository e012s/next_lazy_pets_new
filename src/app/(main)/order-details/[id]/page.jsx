import RedirectToFlatOrderDetails from "./RedirectToFlatOrderDetails";

/** Capacitor static export: keep legacy `/order-details/_/` bookmark working. */
export function generateStaticParams() {
  return [{ id: "_" }];
}

export default function Page() {
  return <RedirectToFlatOrderDetails />;
}