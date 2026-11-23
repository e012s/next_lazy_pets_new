import { isCapacitorApp, loadLocale } from "@/library/preferences";
import { normalizePathname, localPhoneFromApi } from "@/services/functionService";
import appConfig from "../../appconfig.json";
import { accountFor } from "@/services/mock/accounts";

/* ── thirdPartyGlobal ── */

/** Legacy string list (avoid for apply `service_area`; use `APPLY_REGION_OPTIONS_FALLBACK`). */
export const APPLY_REGIONS_FALLBACK = ["港島", "九龍", "新界東", "新界西", "離島"];

/** Same as workspace `third_party_global.regions`. */
export const APPLY_REGION_OPTIONS_FALLBACK = [
  { code: "HK", name: "香港區" },
  { code: "KLN", name: "九龍區" },
  { code: "NT", name: "新界區" },
  { code: "RR", name: "偏遠區" },
  { code: "SA", name: "指定地區" },
];

export const PET_VISIT_SERVICES_FALLBACK = [
  "寵物散步",
  "上門照顧",
  "上門過夜照顧",
  "寵物美容 (上門)",
];

export const REPAIR_SERVICE_GROUPS_FALLBACK = [
  { title: "水電 · 喉管", items: ["水電維修", "更換食水喉"] },
  { title: "冷氣 · 電器", items: ["冷氣更換", "電力工程", "冷氣喉管改裝"] },
  { title: "傢俱 · 裝修", items: ["傢俱安裝", "油漆翻新", "地板翻新"] },
  { title: "大型工程", items: ["天台防漏", "渠務工程", "外牆批盪"] },
];

function skillEntryFromGlobal(global, skillId) {
  const skills = global?.skills;
  if (!Array.isArray(skills)) return null;
  return skills.find((entry) => Number(entry?.id) === skillId) ?? null;
}

function labelFromUnknown(item) {
  if (typeof item === "string") return item.trim();
  if (!item || typeof item !== "object") return "";
  return String(item.name ?? item.label ?? item.title ?? item.text ?? "").trim();
}

function labelsFromList(list) {
  if (!Array.isArray(list)) return [];
  return list.map(labelFromUnknown).filter(Boolean);
}

export function regionLabelsFromGlobal(global) {
  return applyRegionsFromGlobal(global).map((row) => row.name);
}

/** Apply form pills: `{ code, name }[]` from `global.regions`. */
export function applyRegionsFromGlobal(global) {
  const raw = global?.regions ?? global?.region;
  if (!Array.isArray(raw)) return [...APPLY_REGION_OPTIONS_FALLBACK];

  const options = raw
    .map((row) => {
      if (typeof row === "string") {
        const name = row.trim();
        return name ? { code: name, name } : null;
      }
      if (!row || typeof row !== "object") return null;
      const code = String(row.code ?? row.id ?? "").trim();
      const name = labelFromUnknown(row);
      if (!code || !name) return null;
      return { code, name };
    })
    .filter(Boolean);

  return options.length > 0 ? options : [...APPLY_REGION_OPTIONS_FALLBACK];
}

function normalizeServiceGroup(entry) {
  if (!entry || typeof entry !== "object") return null;
  const title = labelFromUnknown(entry.title ?? entry.category ?? entry.group ?? entry.name);
  const items = labelsFromList(
    entry.items ?? entry.services ?? entry.children ?? entry.skills ?? entry.list,
  );
  if (!title || items.length === 0) return null;
  return { title, items };
}

function groupsFromSkillsTree(skills) {
  if (!skills) return [];
  if (Array.isArray(skills)) {
    const asGroups = skills.map(normalizeServiceGroup).filter(Boolean);
    if (asGroups.length > 0) return asGroups;
    const flat = labelsFromList(skills);
    return flat.length > 0 ? [{ title: "服務", items: flat }] : [];
  }
  if (typeof skills === "object") {
    return Object.entries(skills)
      .map(([key, value]) => {
        const items = labelsFromList(value);
        if (items.length === 0) return null;
        return { title: labelFromUnknown(key) || "服務", items };
      })
      .filter(Boolean);
  }
  return [];
}

export function petVisitServicesFromGlobal(global) {
  const petSkill = skillEntryFromGlobal(global, 2);
  const fromPetSkill = labelsFromList(petSkill?.groups);
  if (fromPetSkill.length > 0) return fromPetSkill;
  const fromPetGroups = groupsFromSkillsTree(petSkill?.groups);
  if (fromPetGroups.length === 1 && fromPetGroups[0].items.length > 0) {
    return fromPetGroups[0].items;
  }
  if (fromPetGroups.length > 0) {
    return fromPetGroups.flatMap((group) => group.items);
  }

  const raw =
    global?.pet_skills ??
    global?.pet_services ??
    (global?.skills && typeof global.skills === "object" ? global.skills.pet : null) ??
    (Array.isArray(global?.skills) ? global.skills : null);
  const labels = labelsFromList(raw);
  if (labels.length > 0) return labels;
  const grouped = groupsFromSkillsTree(raw);
  if (grouped.length === 1 && grouped[0].items.length > 0) return grouped[0].items;
  return PET_VISIT_SERVICES_FALLBACK;
}

export function repairServiceGroupsFromGlobal(global) {
  const repairSkill = skillEntryFromGlobal(global, 1);
  const fromRepairSkill = groupsFromSkillsTree(repairSkill?.groups);
  if (fromRepairSkill.length > 0) return fromRepairSkill;

  const raw =
    global?.repair_skills ??
    global?.repair_services ??
    (global?.skills && typeof global.skills === "object" ? global.skills.repair : null);
  const fromTree = groupsFromSkillsTree(raw);
  if (fromTree.length > 0) return fromTree;
  if (Array.isArray(global?.skills)) {
    const fromAll = groupsFromSkillsTree(global.skills);
    if (fromAll.length > 0) return fromAll;
  }
  return REPAIR_SERVICE_GROUPS_FALLBACK;
}

/* ── profile ── */

export const PROFILE_ENDPOINT = "retrieve_third_party_user_profile";
export const HOME = "/";

export const PUBLIC_AUTH_PATHS = new Set(["/login", "/verification"]);

export function isPublicAuthPath(pathname) {
  return PUBLIC_AUTH_PATHS.has(normalizePathname(pathname));
}

const SKILL_TO_ROLE = { 1: "repair", 2: "pet" };

const ACCOUNT_STATUS = { ACTIVE: 1, DISABLED: 2, BLOCKED: 3 };
const SERVICE_STATUS = { ACTIVE: 2 };

function roleFromSkillIds(skill) {
  if (!Array.isArray(skill) || skill.length === 0) return null;
  for (const entry of skill) {
    const id = Number(entry);
    if (SKILL_TO_ROLE[id]) return SKILL_TO_ROLE[id];
  }
  return null;
}

function pickUser(data) {
  if (!data || typeof data !== "object") return null;
  if (data.user && typeof data.user === "object") return data.user;
  return data;
}

function registeredFromLegacyFlags(data) {
  const record = pickUser(data);
  if (!record) return null;
  if ("is_new_user" in record) {
    const v = record.is_new_user;
    if (v === 0 || v === "0") return true;
    if (v === 1 || v === "1") return false;
  }
  for (const key of ["registered", "is_registered"]) {
    if (!(key in record)) continue;
    const v = record[key];
    if (v === true || v === 1 || v === "1") return true;
    if (v === false || v === 0 || v === "0") return false;
  }
  return null;
}

function registeredFromProfileData(data) {
  const user = pickUser(data);
  if (user?.need_basic_info === true) return false;
  if (Array.isArray(user?.services)) {
    const active = user.services.some(
      (row) => Number(row?.status) === SERVICE_STATUS.ACTIVE,
    );
    if (active) return true;
  }
  const legacy = registeredFromLegacyFlags(data);
  if (legacy === true) return true;
  if (legacy === false) return false;
  return user?.need_basic_info === false;
}

function simplifyProfileUser(user) {
  if (!user || typeof user !== "object") return null;
  const phone = String(user.phone ?? "").replace(/\D/g, "");
  const localPhone = phone.length > 8 ? phone.slice(-8) : phone;
  return {
    name: String(user.name ?? "").trim(),
    nameEn: String(user.name_en ?? "").trim(),
    phone: localPhone,
    email: String(user.email ?? "").trim(),
    profileImage: String(user.profile_image ?? "").trim(),
    gender: user.gender != null ? Number(user.gender) : null,
    accountStatus: user.status != null ? Number(user.status) : null,
    skills: Array.isArray(user.skill) ? user.skill.map((id) => Number(id)) : [],
    needBasicInfo: user.need_basic_info === true,
    dateBirth: user.date_birth != null ? String(user.date_birth).trim() : "",
    companyName:
      user.company_name != null ? String(user.company_name).trim() : "",
    identityCardFront: String(user.identity_card?.front ?? "").trim(),
    identityCardBack: String(user.identity_card?.back ?? "").trim(),
    serviceAreas: Array.isArray(user.service_area) ? user.service_area : [],
    services: Array.isArray(user.services)
      ? user.services.map((row) => ({
          service: row?.service,
          serviceName: row?.service_name ?? "",
          status: row?.status != null ? Number(row.status) : null,
          statusName: row?.status_name ?? "",
          skills: Array.isArray(row?.skills)
            ? row.skills.map((skill) => ({
                title: String(skill?.title ?? "").trim(),
                content: String(skill?.content ?? "").trim(),
              }))
            : [],
        }))
      : [],
    certificates: Array.isArray(user.certificates) ? user.certificates : [],
    extraInfo: Array.isArray(user.extra_info) ? user.extra_info : [],
  };
}

function parseProfileResponse(res) {
  if (!res?.status || !res.data || typeof res.data !== "object") {
    return { ok: false, message: res?.message };
  }
  const data = res.data;
  const user = pickUser(data);
  const simplified = simplifyProfileUser(user);
  if (!simplified?.phone) {
    return { ok: false, message: res?.message ?? "未登入" };
  }
  return { ok: true, data, user, simplified, message: res.message };
}

export function sessionFromProfileResponse(res) {
  const parsed = parseProfileResponse(res);
  if (!parsed.ok) return { authenticated: false };

  const { data, simplified } = parsed;
  const user = data.user && typeof data.user === "object" ? data.user : data;
  const role =
    (typeof data.role === "string" && data.role) ||
    (typeof user.role === "string" && user.role) ||
    roleFromSkillIds(simplified.skills) ||
    "pet";

  const active =
    simplified.accountStatus == null ||
    simplified.accountStatus === ACCOUNT_STATUS.ACTIVE;
  if (!active) return { authenticated: false };

  return {
    authenticated: true,
    phone: simplified.phone,
    role,
    registered: registeredFromProfileData(data),
    next: HOME,
    needBasicInfo: simplified.needBasicInfo,
    profile: simplified,
  };
}

export async function readClientSession() {
  /* Dynamic import: this file is also loaded by proxy.js / server routes. */
  const { getProfile } = await import("@/actions/Authenticate");
  const res = await getProfile();
  const session = sessionFromProfileResponse(res);
  return res?.transient ? { ...session, transient: true } : session;
}

export async function markClientRegistered() {
  if (isCapacitorApp()) {
    return readClientSession();
  }
  try {
    const locale = encodeURIComponent(loadLocale());
    const res = await fetch(`/api/auth/register?locale=${locale}`, {
      method: "POST",
      credentials: "same-origin",
    });
    if (!res.ok) return { authenticated: false };
    return await res.json();
  } catch {
    return { authenticated: false };
  }
}

/* ── localAuth ── */

export function isLocalLoginMode() {
  return appConfig.loginUseWorkspaceApi === false;
}

const REJECTED = "此電話號碼未能登入";
const CODE_FAIL = "驗證碼無效";

/** Mock SMS — only `expertAccounts` phones succeed. */
export async function localLoginSendCode({ phone }) {
  const digits = localPhoneFromApi(phone);
  if (digits.length !== 8 || !accountFor(digits)) {
    return { status: false, message: REJECTED };
  }
  return { status: true, message: "驗證碼已發送" };
}

/** Mock OTP — sets HttpOnly cookies via `/api/auth/local-verify`. */
export async function localLoginVerifyCode(body) {
  try {
    const res = await fetch("/api/auth/local-verify", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return await res.json();
  } catch {
    return { status: false, message: CODE_FAIL };
  }
}
