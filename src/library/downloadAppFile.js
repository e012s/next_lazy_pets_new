import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

function resolveUrl(urlOrPath) {
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  return new URL(urlOrPath, window.location.href).href;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("讀取檔案失敗"));
    reader.readAsDataURL(blob);
  });
}

function downloadInBrowser(url, filename) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function downloadAppFile({ url, filename }) {
  const resolved = resolveUrl(url);
  const safeName = String(filename ?? "download").replace(/[^\w.\-]+/g, "_");

  if (!Capacitor.isNativePlatform()) {
    downloadInBrowser(resolved, safeName);
    return;
  }

  const response = await fetch(resolved);
  if (!response.ok) {
    throw new Error("下載月結單失敗");
  }
  const blob = await response.blob();
  const base64 = await blobToBase64(blob);

  const written = await Filesystem.writeFile({
    path: safeName,
    data: base64,
    directory: Directory.Cache,
    recursive: true,
  });

  try {
    await Share.share({
      title: safeName,
      url: written.uri,
      dialogTitle: "月結單",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err ?? "");
    if (/cancel|canceled|dismiss|abort|not shareable/i.test(message)) return;
    throw err;
  }
}