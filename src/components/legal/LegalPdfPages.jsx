"use client";

import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

// worker 放在 public/pdf，版本跟 react-pdf 內的 pdfjs-dist 一致
pdfjs.GlobalWorkerOptions.workerSrc = "/pdf/pdf.worker.min.mjs";

export default function LegalPdfPages({ file }) {
  const containerRef = useRef(null);
  const [numPages, setNumPages] = useState(0);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const update = () => setWidth(el.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="flex w-full flex-col items-center">
      {failed ? (
        <p role="alert" className="px-5 py-10 text-center text-[14px] text-[#797979]">
          無法載入文件，請稍後再試。
        </p>
      ) : (
        <Document
          file={file}
          onLoadSuccess={({ numPages: total }) => setNumPages(total)}
          onLoadError={() => setFailed(true)}
          loading={<p className="px-5 py-10 text-center text-[14px] text-[#797979]">載入中…</p>}
          error={null}
        >
          {width > 0
            ? Array.from({ length: numPages }, (_, index) => (
                <Page
                  key={index}
                  pageNumber={index + 1}
                  width={width}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                  className="mb-2.5"
                />
              ))
            : null}
        </Document>
      )}
    </div>
  );
}
