import { Capacitor } from "@capacitor/core";
import appConfig from "../../appconfig.json";

/** Android needs `android/app/google-services.json` before `PushNotifications.register()`. */
export function isNativePushEnabled() {
  if (!Capacitor.isNativePlatform()) return false;
  if (Capacitor.getPlatform() === "android") {
    return appConfig.androidFcmEnabled === true;
  }
  return true;
}