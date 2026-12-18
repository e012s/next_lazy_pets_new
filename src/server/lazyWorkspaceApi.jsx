import appConfig from "../../appconfig.json";

export const LAZY_WORKSPACE_API_URL = appConfig.apiBaseUrl.replace(/\/$/, "");

/** Workspace token from real login — the only auth cookie (HttpOnly). */
export const WORKSPACE_TOKEN_COOKIE = "lp_workspace_token";

/**
 * @template T
 * @typedef {{ status: boolean; message?: string; data?: T; error?: string }} LazyWorkspaceResponse
 */

/**
 * @typedef {{ holidays?: unknown[]; districts?: unknown[]; regions?: { code?: string; name?: string }[]; skills?: unknown; [key: string]: unknown }} ThirdPartyGlobalPayload
 * @typedef {{ token?: string; [key: string]: unknown }} SupplierLoginPayload
 * @typedef {{ token?: string; [key: string]: unknown }} ThirdPartyLoginPayload
 * @typedef {{ id?: number; name?: string; name_en?: string; phone?: string; email?: string; gender?: number; profile_image?: string; status?: number; skill?: number[]; need_basic_info?: boolean; service_area?: unknown[]; services?: { service?: number; service_name?: string; status?: number; status_name?: string; skills?: unknown[] }[]; [key: string]: unknown }} ThirdPartyProfileUser
 * @typedef {{ user?: ThirdPartyProfileUser; is_new_user?: number; token?: string; [key: string]: unknown }} ThirdPartyProfileData
 * @typedef {{ id?: number; name?: string; groups?: unknown[]; [key: string]: unknown }} ThirdPartyServiceCatalog
 * @typedef {{ services?: ThirdPartyServiceCatalog[]; [key: string]: unknown }} ThirdPartyServicesPayload
 * @typedef {{ id?: number; name?: string; groups?: { title?: string; items?: { content?: string; is_need_cert?: boolean }[] }[]; [key: string]: unknown }} ThirdPartySkillCatalog
 * @typedef {{ services?: ThirdPartySkillCatalog[]; [key: string]: unknown }} ThirdPartySkillsPayload
 * @typedef {{ locale?: string; token?: string | null; body?: Record<string, unknown> }} PostWorkspaceOptions
 * @typedef {{ locale?: string; token?: string | null; formData: FormData }} PostWorkspaceMultipartOptions
 */

/**
 * @template T
 * @param {string} endpoint
 * @param {PostWorkspaceOptions} [options]
 * @returns {Promise<LazyWorkspaceResponse<T>>}
 */
export async function postWorkspaceEndpoint(endpoint, { locale = "cn", token = null, body = {} } = {}) {
  const url = new URL(`${LAZY_WORKSPACE_API_URL}/${endpoint}`);
  url.searchParams.set("locale", locale);

  const headers = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.token = token;
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const json = await response.json();
    if (!response.ok && json.status !== true) {
      return {
        status: false,
        message: json.message ?? "請求失敗",
        error: `HTTP ${response.status}`,
      };
    }
    return json;
  } catch (error) {
    const message = error instanceof Error ? error.message : "請求失敗";
    return { status: false, message, error: message };
  }
}

/**
 * @param {PostWorkspaceOptions} [options]
 * @returns {Promise<LazyWorkspaceResponse<ThirdPartyGlobalPayload>>}
 */
export function postThirdPartyGlobal(options = {}) {
  return postWorkspaceEndpoint("third_party_global", options);
}

/**
 * @param {PostWorkspaceOptions} [options]
 * @returns {Promise<LazyWorkspaceResponse<unknown>>}
 */
export function postThirdPartyLoginSendCode(options = {}) {
  return postWorkspaceEndpoint("third_party_login_send_code", options);
}

/**
 * @param {PostWorkspaceOptions} [options]
 * @returns {Promise<LazyWorkspaceResponse<ThirdPartyLoginPayload>>}
 */
export function postThirdPartyLoginVerifyCode(options = {}) {
  return postWorkspaceEndpoint("third_party_login_verify_code", options);
}

/**
 * @param {PostWorkspaceOptions} [options]
 * @returns {Promise<LazyWorkspaceResponse<ThirdPartyProfileData>>}
 */
export function postRetrieveThirdPartyUserProfile(options = {}) {
  return postWorkspaceEndpoint("retrieve_third_party_user_profile", options);
}

/**
 * POST `retrieve_third_party_services` — 不需 token。
 * @param {PostWorkspaceOptions} [options]
 * @returns {Promise<LazyWorkspaceResponse<ThirdPartyServicesPayload>>}
 */
export function postRetrieveThirdPartyServices(options = {}) {
  return postWorkspaceEndpoint("retrieve_third_party_services", { ...options, token: null });
}

/**
 * POST `retrieve_third_party_skills` — 不需 token。
 * @param {PostWorkspaceOptions} [options]
 * @returns {Promise<LazyWorkspaceResponse<ThirdPartySkillsPayload>>}
 */
export function postRetrieveThirdPartySkills(options = {}) {
  return postWorkspaceEndpoint("retrieve_third_party_skills", { ...options, token: null });
}

/**
 * POST multipart — e.g. `apply_third_parties`.
 * @template T
 * @param {string} endpoint
 * @param {PoshtWorkspaceMultipartOptions} options
 * @returns {Promise<LazyWorkspaceResponse<T>>}
 */
export async function postWorkspaceMultipart(endpoint, { locale = "cn", token = null, formData }) {
  const url = new URL(`${LAZY_WORKSPACE_API_URL}/${endpoint}`);
  url.searchParams.set("locale", locale);

  const headers = {};
  if (token) {
    headers.token = token;
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: formData,
      cache: "no-store",
    });

    const json = await response.json();
    if (!response.ok && json.status !== true) {
      return {
        status: false,
        message: json.message ?? "請求失敗",
        error: `HTTP ${response.status}`,
      };
    }
    return json;
  } catch (error) {
    const message = error instanceof Error ? error.message : "請求失敗";
    return { status: false, message, error: message };
  }
}
