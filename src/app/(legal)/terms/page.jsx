import LegalPdfViewer from "@/components/legal/LegalPdfViewer";

export const metadata = { title: "服務條款" };

export default function Page() {
  return <LegalPdfViewer title="服務條款" file="/pdf/terms-of-service.pdf" />;
}
