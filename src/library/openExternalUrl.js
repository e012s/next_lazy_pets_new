import { Capacitor } from "@capacitor/core";

/** Open in system browser / app handler; keeps the in-app WebView on the current page. */
export async function openExternalUrl(url) {
  if (typeof window === "undefined" || !url) return false;

  if (Capacitor.isNativePlatform()) {
    try {
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url });
      return true;
    } catch {
      window.location.href = url;
      return true;
    }
  }

  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
  return true;
}