import axios from "axios";
import appConfig from "../../appconfig.json";
import { isCapacitorApp, loadLocale, loadToken } from "@/library/preferences";

/* ── Multipart axios（FormData 勿手設 boundary） ── */

const workspaceBaseUrl = appConfig.apiBaseUrl.replace(/\/$/, "");

export const workspaceMediaApi = axios.create({
  baseURL: workspaceBaseUrl,
});

const proxyMediaApi = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

function withLocale(config) {
  config.params = { ...config.params, locale: loadLocale() };
  return config;
}

function stripMultipartContentType(config) {
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    if (typeof config.headers?.set === "function") {
      config.headers.set("Content-Type", false);
    } else if (config.headers) {
      delete config.headers["Content-Type"];
      delete config.headers["content-type"];
    }
  }
  return config;
}

workspaceMediaApi.interceptors.request.use(withLocale);
workspaceMediaApi.interceptors.request.use(stripMultipartContentType);
workspaceMediaApi.interceptors.request.use(async (config) => {
  const token = await loadToken();
  if (token) config.headers.token = token;
  return config;
});

proxyMediaApi.interceptors.request.use(withLocale);
proxyMediaApi.interceptors.request.use(stripMultipartContentType);

function mediaClient() {
  return isCapacitorApp() ? workspaceMediaApi : proxyMediaApi;
}

const apiMedia = {};
for (const method of [
  "request",
  "get",
  "delete",
  "head",
  "options",
  "post",
  "put",
  "patch",
]) {
  apiMedia[method] = (...args) => mediaClient()[method](...args);
}

apiMedia.workspace = workspaceMediaApi;

/** Browser: `/api/<endpoint>` BFF multipart。Capacitor: workspace + Header `token`。 */
export default apiMedia;