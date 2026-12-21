import LegalPdfViewer from "@/components/legal/LegalPdfViewer";

export const metadata = { title: "儲值金條款" };

export default function Page() {
  return <LegalPdfViewer title="儲值金條款" file="/pdf/wallet-terms.pdf" />;
}
