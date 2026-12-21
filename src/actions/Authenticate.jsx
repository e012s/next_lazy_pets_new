"use client";

import api from "@/library/Axios.jsx";
import appConfig from "../../appconfig.json";
import {
  clearAuthStorage,
  isCapacitorApp,
  loadLocale,
  loadToken,
  saveToken,
} from "@/library/preferences";
import {
  isLocalLoginMode,
  localLoginSendCode,
  localLoginVerifyCode,
} from "@/services/auth";
import { mockThirdPartyGlobalData } from "@/services/mock/thirdPartyGlobal";
import { resetWalletCache } from "@/hooks/useWallet";
import { resetOrdersCache } from "@/hooks/useOrders";

export default useAuthenticate;

export function useAuthenticate() {
  return {
    third_party_global,
    third_party_login_send_code,
    third_party_login_verify_code,
    logout,
    device_token,
    retrieve_third_party_user_profile,
    retrieve_third_party_services,
    retrieve_third_party_skills,
    apply_third_parties,
    retrieve_third_party_new_orders,
    third_party_accept_online_order,
    third_party_submit_quote,
    retrieve_third_party_quotes,
    retrieve_third_party_wallet,
    third_party_wallet_top_up,
    retrieve_third_party_my_orders,
    third_party_start_online_order,
    third_party_store_order_report,
    retrieve_third_party_order_reports,
    third_party_complete_online_order,
    retrieve_third_party_order_detail,
    supplier_order_guest_whatsapp,
  };
}

/** 專家 App 推播綁定： `userable_type` 3（師傅） */
export const USERABLE_TYPE_EXPERT = 3;

function fail(error, message) {
  return error?.response?.data ?? { status: false, message };
}

function withBraintreeTesting(form = {}) {
  return appConfig.braintreeTesting === true ? { ...form, is_testing: true } : form;
}

/* ── 1. 啟動／登入／推播綁定 ── */

export async function third_party_global(form = {}, locale) {
  if (isLocalLoginMode()) return { status: true, data: mockThirdPartyGlobalData() };
  try {
    const res = await api.post("third_party_global", form, locale ? { params: { locale } } : undefined);
    return res.data;
  } catch {
    return { status: false, message: "獲取全局數據失敗" };
  }
}

export async function third_party_login_send_code(form) {
  if (isLocalLoginMode()) return localLoginSendCode(form);
  try {
    const res = await api.workspace.post("third_party_login_send_code", form);
    return res.data;
  } catch (error) {
    return fail(error);
  }
}

export async function third_party_login_verify_code(form) {
  if (isLocalLoginMode()) return localLoginVerifyCode(form);
  try {
    const res = await api.post("third_party_login_verify_code", form);
    await saveNativeToken(res.data);
    return res.data;
  } catch (error) {
    return fail(error);
  }
}

/** App：把 verify 回傳的 token 存進 Preferences（網頁版由 BFF 寫 HttpOnly cookie）。 */
async function saveNativeToken(result) {
  if (!isCapacitorApp() || !result?.status) return;
  const nested = result?.data && typeof result.data === "object" ? result.data.token : null;
  const token =
    (typeof nested === "string" && nested) ||
    (typeof result?.token === "string" ? result.token : null);
  if (token) await saveToken(token);
}

export async function logout() {
  if (!isCapacitorApp()) {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
  }
  await clearAuthStorage();
  resetWalletCache();
  resetOrdersCache();
}

export async function device_token(form) {
  try {
    const res = await api.post("device_token", form);
    return res.data;
  } catch (error) {
    return fail(error, "設備綁定失敗");
  }
}

/* ── 2. 個人資料／申請開通服務 ── */

/** 網絡失敗時回 `transient: true`，SessionContext 會保留舊 session。 */
export async function retrieve_third_party_user_profile() {
  try {
    const res = await api.post("retrieve_third_party_user_profile", {});
    return res.data;
  } catch (error) {
    return error?.response?.data ?? { status: false, transient: true };
  }
}

export async function retrieve_third_party_services(form = {}) {
  try {
    const res = await api.post("retrieve_third_party_services", form);
    return res.data;
  } catch (error) {
    return fail(error);
  }
}

/** 不需 token；`service` 1 維修／2 寵物（選填）。 */
export async function retrieve_third_party_skills({ service } = {}) {
  try {
    const res = await api.post("retrieve_third_party_skills", service != null ? { service: Number(service) } : {});
    return res.data;
  } catch (error) {
    return fail(error, "載入服務類別失敗");
  }
}

/** multipart（身份證／證書檔案）：網頁走 `/api/apply_third_parties` BFF，App 直接打 workspace。 */
export async function apply_third_parties(formData) {
  const native = isCapacitorApp();
  const base = native
    ? `${appConfig.apiBaseUrl.replace(/\/$/, "")}/apply_third_parties`
    : "/api/apply_third_parties";
  try {
    const token = native ? await loadToken() : null;
    if (native && !token) return { status: false, message: "未登入" };
    const res = await fetch(`${base}?locale=${encodeURIComponent(loadLocale())}`, {
      method: "POST",
      credentials: native ? "omit" : "same-origin",
      headers: native ? { token } : undefined,
      body: formData,
    });
    const json = await res.json();
    if (!res.ok && json?.status !== true) {
      return { status: false, message: json?.message ?? "申請提交失敗" };
    }
    return json;
  } catch (error) {
    return { status: false, message: error instanceof Error ? error.message : "申請提交失敗" };
  }
}

/* ── 3. 訂單池 ── */

/** `service` 1 維修／2 寵物（必填）；`region_filter`、`day_filter`、`page` 選填。 */
export async function retrieve_third_party_new_orders(form) {
  try {
    const res = await api.post("retrieve_third_party_new_orders", form);
    return res.data;
  } catch (error) {
    return fail(error, "載入訂單池失敗");
  }
}

/* ── 4. 寵物接單 ── */

/** `order_ids` 原樣傳回池卡片的 `order_ids`（只限寵物）。 */
export async function third_party_accept_online_order(form) {
  try {
    const res = await api.post("third_party_accept_online_order", form);
    return res.data;
  } catch (error) {
    return fail(error, "接單失敗");
  }
}

/* ── 5. 維修報價 ── */

/**
 * `order_id` = 池的 `first_order_id`；`price_type` 1 固定價（`price`）／2 範圍（`price_min`、`price_max`）；
 * `visit_time_type` 1 跟客人時間／2 建議時間（`visit_date` Y-m-d、`visit_time_from`、`visit_time_to`）。
 */
export async function third_party_submit_quote(form) {
  try {
    const res = await api.post("third_party_submit_quote", form);
    return res.data;
  } catch (error) {
    return fail(error, "提交報價失敗");
  }
}

/** `status` 1–5、`page`（每頁 10）選填。 */
export async function retrieve_third_party_quotes(form = {}) {
  try {
    const res = await api.post("retrieve_third_party_quotes", form);
    return res.data;
  } catch (error) {
    return fail(error, "載入報價失敗");
  }
}

/* ── 6. 儲值金 ── */

/** `page`、`per_page`；`with_client_token: 1` 多回 Braintree client token。 */
export async function retrieve_third_party_wallet(form = {}) {
  try {
    const res = await api.post("retrieve_third_party_wallet", withBraintreeTesting(form));
    return res.data;
  } catch (error) {
    return fail(error, "載入儲值金失敗");
  }
}

/** `amount` 必須是 `top_up_options` 之一；`payment_method_nonce` 來自 Drop-in。 */
export async function third_party_wallet_top_up(form) {
  try {
    const res = await api.post("third_party_wallet_top_up", withBraintreeTesting(form));
    return res.data;
  } catch (error) {
    return fail(error, "增值失敗");
  }
}

/* ── 7. 我的訂單／開始服務／報告／完成 ── */

/** `tab` 1 今日／2 即將／3 已完成；`service`、`page`（每頁 10）選填。不可用於 /income。 */
export async function retrieve_third_party_my_orders(form = {}) {
  try {
    const res = await api.post("retrieve_third_party_my_orders", form);
    return res.data;
  } catch (error) {
    return fail(error, "載入訂單失敗");
  }
}

export async function third_party_start_online_order(form) {
  try {
    const res = await api.post("third_party_start_online_order", form);
    return res.data;
  } catch (error) {
    return fail(error, "開始服務失敗");
  }
}

/** `order_id`、`message`、`photos`（base64 data URL 陣列；/api 代理只轉 JSON）。 */
export async function third_party_store_order_report(form) {
  try {
    const res = await api.post("third_party_store_order_report", form);
    return res.data;
  } catch (error) {
    return fail(error, "上傳報告失敗");
  }
}

export async function retrieve_third_party_order_reports(form) {
  try {
    const res = await api.post("retrieve_third_party_order_reports", form);
    return res.data;
  } catch (error) {
    return fail(error, "載入報告失敗");
  }
}

export async function third_party_complete_online_order(form) {
  try {
    const res = await api.post("third_party_complete_online_order", form);
    return res.data;
  } catch (error) {
    return fail(error, "完成服務失敗");
  }
}

/* ── API 文件未有（呼叫方會退回電話 WhatsApp） ── */

export async function supplier_order_guest_whatsapp(form) {
  try {
    const res = await api.post("supplier_order_guest_whatsapp", form);
    return res.data;
  } catch (error) {
    return fail(error);
  }
}

export async function retrieve_third_party_income(form = {}) {
  try {
    const res = await api.post("retrieve_third_party_income", form);
    return res.data;
  } catch (error) {
    return fail(error, "載入收入失敗");
  }
}

/** 師傅主頁：名稱、下一單、本月收入、待完成、儲值金、即將服務、待處理。 */
export async function retrieve_third_party_main_page(form = {}) {
  try {
    const res = await api.post("retrieve_third_party_main_page", form);
    return res.data;
  } catch (error) {
    return fail(error, "載入主頁失敗");
  }
}

export async function retrieve_third_party_order_detail(form) {
  try {
    const res = await api.post("retrieve_third_party_order_detail", form);
    return res.data;
  } catch (error) {
    return fail(error, "載入訂單失敗");
  }
}
/** v1.12 新增信用卡（保存到師傅自己的 Braintree 顧客）：`nonce`；`card_status` 選填（不傳＝備用，第一張自動預設）。 */
export async function third_party_create_payment_method(form) {
  try {
    const res = await api.post("third_party_create_payment_method", withBraintreeTesting(form));
    return res.data;
  } catch (error) {
    return fail(error, "新增信用卡失敗");
  }
}

export async function third_party_wallet_check_promo_code(form) {
  try {
    const res = await api.post("third_party_wallet_check_promo_code", form);
    return res.data;
  } catch (error) {
    return fail(error, "優惠碼無效");
  }
}

/**
 * 刪除信用卡／設為預設信用卡（v1.12）。
 * is_delete_card 1＝刪除；不刪除時 card_status 1＝設為預設。回傳更新後的 data.cards[]。
 */
export async function third_party_update_payment_method(form) {
  try {
    const res = await api.post("third_party_update_payment_method", withBraintreeTesting(form));
    return res.data;
  } catch (error) {
    return fail(error, "更新失敗");
  }
}
