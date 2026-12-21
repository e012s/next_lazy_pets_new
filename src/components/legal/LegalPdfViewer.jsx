"use client";

import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Screen } from "@/components/Screen";
import { useSession } from "@/context/SessionContext";
import { navigate } from "@/library/navigation";

// react-pdf 只能在瀏覽器執行，跳過 SSR / 靜態輸出
const LegalPdfPages = dynamic(() => import("./LegalPdfPages"), {
  ssr: false,
  loading: () => <p className="px-5 py-10 text-center text-[14px] text-[#797979]">載入中…</p>,
});

export default function LegalPdfViewer({ title, file }) {
  const router = useRouter();
  const loggedIn = useSession()?.authenticated === true;
  const fromApp = useRef(false);

  useEffect(() => {
    try {
      fromApp.current = sessionStorage.getItem("legal_from_app") === "1";
      sessionStorage.removeItem("legal_from_app");
    } catch {}
  }, []);

  function goBack() {
    if (fromApp.current) router.back();
    else navigate(loggedIn ? "/" : "/login", "replace");
  }

  return (
    <Screen title={title} onBack={goBack}>
      <div className="bg-white">
        <LegalPdfPages file={file} />
      </div>
    </Screen>
  );
}
