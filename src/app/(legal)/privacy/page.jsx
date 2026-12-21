import LegalPdfViewer from "@/components/legal/LegalPdfViewer";

export const metadata = { title: "私隱政策" };

export default function Page() {
  return <LegalPdfViewer title="私隱政策" file="/pdf/privacy-policy.pdf" />;
}
