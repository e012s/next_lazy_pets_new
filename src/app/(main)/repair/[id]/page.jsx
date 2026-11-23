import { redirect } from "next/navigation";

export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export default async function Page({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const qs = new URLSearchParams(query).toString();
  redirect(qs ? `/order-details/${id}?${qs}` : `/order-details/${id}`);
}