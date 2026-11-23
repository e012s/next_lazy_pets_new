import { redirect } from "next/navigation";

export const metadata = { title: "提交報告" };

export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export default async function Page({ params }) {
  const { id } = await params;
  redirect(`/orders/${id}/report`);
}
