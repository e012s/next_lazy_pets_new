"use client";

import { Suspense } from "react";
import { PhotoBrowserProvider } from "@/components/PhotoBrowser/PhotoBrowserProvider";
import { RepairQuoteProvider } from "@/components/repair/RepairQuoteProvider";
import { SessionProvider } from "@/context/SessionContext";
import { ThirdPartyGlobalProvider } from "@/context/ThirdPartyGlobalContext";
import { AppNavigationBridge } from "@/library/navigation";
import { CapacitorNativeChrome } from "@/components/CapacitorNativeChrome";
import { PushDeviceBind } from "@/components/PushDeviceBind";
import { isNativePushEnabled } from "@/library/nativePush";

export function AppProviders({ children }) {
  return (
    <Suspense fallback={null}>
      <CapacitorNativeChrome />
      <AppNavigationBridge />
      <SessionProvider>
        {isNativePushEnabled() ? <PushDeviceBind /> : null}
        <ThirdPartyGlobalProvider>
          <PhotoBrowserProvider>
            <RepairQuoteProvider>{children}</RepairQuoteProvider>
          </PhotoBrowserProvider>
        </ThirdPartyGlobalProvider>
      </SessionProvider>
    </Suspense>
  );
}
