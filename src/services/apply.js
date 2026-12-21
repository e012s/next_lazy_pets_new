import { primeSessionCache } from "@/context/SessionContext";
import {
  sessionFromProfileResponse,
  PET_VISIT_SERVICES_FALLBACK,
  REPAIR_SERVICE_GROUPS_FALLBACK,
} from "@/services/auth";
import {
  phone as formatPhoneDisplay,
  validateDob,
} from "@/services/functionService";
import { apply_third_parties } from "@/actions/Authenticate";

/*
 * apply.js — 專家申請（寵物 service 2 / 維修 service 1）
 *
 * 區塊順序（由上到落修改時對照）：
 *   1. Apply Role        — /apply/role 入口卡片與申請狀態
 *   2. Apply Submitted   — /apply/submitted 摘要、步驟條、提交後 session
 *   3. Form Catalog      — retrieve_third_party_skills → 表單選項結構
 *   4. Form Session      — profile 預填姓名、地區、身份證預覽等
 *   5. Form Initial State— petFormFromSession / repairFormFromSession / empty*
 *   6. Skill JSON        — POST multipart 的 skill 字串
 *   7. Validation Errors — APPLY_ERRORS 文案（表單 error 顯示）
 *   8. Apply Required    — APPLY_REQUIRED 速查（文件用，邏輯在 validate/submit）
 *   9. Multipart Helpers — 組 FormData：檔案、基本資料欄位
 *  10. Form Validation   — validatePet/Repair、assert*
 *  11. Submit            — submitPet/RepairApplication → apply_third_parties
 */

/* ! ----------------------------- */
/* ! Apply Role — /apply/role 選服務類型、href、申請中/已啟用 */
/* ! ----------------------------- */

const ROLE_ROUTE = {
  1: {
    id: "repair",
    href: "/apply/repair",
    next: "下一步：選擇維修子服務",
    detailFallback: "15種子服務",
    iconKey: "apply-repair",
  },
  2: {
    id: "pet",
    href: "/apply/pet",
    next: "下一步：選擇寵物子服務",
    detailFallback: "8種子服務",
    iconKey: "apply-pet",
  },
};

function label(value) {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object") {
    return String(value.name ?? value.title ?? "").trim();
  }
  return "";
}

function totalsBySkillId(global) {
  const map = new Map();
  const list = global?.total;
  if (!Array.isArray(list)) return map;
  for (const entry of list) {
    const skillId = Number(entry?.id);
    if (!skillId) continue;
    const count = Number(entry?.total);
    if (Number.isFinite(count) && count > 0) {
      map.set(skillId, count);
    }
  }
  return map;
}

function mapSkillToChoice(skill, subCount) {
  const skillId = Number(skill?.id);
  const route = ROLE_ROUTE[skillId];
  if (!route) return null;

  const title =
    label(skill.name) || (skillId === 1 ? "維修安裝服務" : "寵物服務");
  const count = Number(subCount);
  const detail =
    Number.isFinite(count) && count > 0
      ? `${count}種子服務`
      : route.detailFallback;

  return {
    skillId,
    id: route.id,
    title,
    detail,
    href: route.href,
    next: route.next,
    icon: route.iconKey,
  };
}

/** `retrieve_third_party_skills` + `third_party_global.total` */
export function applyRoleChoicesFromSkills(services, global) {
  if (!Array.isArray(services) || services.length === 0) return [];
  const totals = totalsBySkillId(global);
  return services
    .map((skill) => {
      const skillId = Number(skill?.id);
      const subCount = totals.get(skillId);
      return mapSkillToChoice(skill, subCount);
    })
    .filter(Boolean)
    .sort((a, b) => a.skillId - b.skillId);
}

/** 已有申請紀錄的 service id（1 申請中／2 啟用／3 停用仍顯示，可查看或再申請視情況）。 */
export function serviceApplicationFromProfile(profile, serviceId) {
  const rows = profile?.services;
  if (!Array.isArray(rows)) return null;
  const row = rows.find(
    (entry) => Number(entry?.service) === Number(serviceId),
  );
  if (!row) return null;
  const status =
    row?.status != null && Number.isFinite(Number(row.status))
      ? Number(row.status)
      : 1;
  return {
    status,
    statusName: String(row?.statusName ?? row?.status_name ?? "").trim(),
    serviceName: String(row?.serviceName ?? row?.service_name ?? "").trim(),
  };
}

export function applyRoleChoicesWithApplication(choices, profile) {
  if (!Array.isArray(choices)) return [];
  return choices.map((choice) => {
    const application = serviceApplicationFromProfile(profile, choice.skillId);
    const submittedHref = `/apply/submitted?service=${choice.skillId}`;
    return {
      ...choice,
      application,
      href:
        application?.status === 1 || application?.status === 2
          ? submittedHref
          : choice.href,
      actionLabel:
        application?.status === 1
          ? "查看申請進度"
          : application?.status === 2
          ? "查看已啟用服務"
          : choice.next,
    };
  });
}

/* ! ----------------------------- */
/* ! Apply Submitted — /apply/submitted 摘要內容與步驟條 */
/* ! ----------------------------- */

function serviceRowFromList(rows, serviceId) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const match = rows.find((row) => Number(row?.service) === Number(serviceId));
  return match ?? rows[rows.length - 1];
}

function serviceRowForApply(user, serviceId) {
  return serviceRowFromList(user?.services, serviceId);
}

function skillsByTitleHint(skills, hint) {
  if (!Array.isArray(skills)) return [];
  const needle = String(hint);
  return skills.filter((row) => String(row?.title ?? "").includes(needle));
}

function areaLabels(user) {
  const areas = user?.service_area;
  if (!Array.isArray(areas)) return [];
  return areas
    .map((row) => {
      if (typeof row === "string") return row.trim();
      if (!row || typeof row !== "object") return "";
      return String(row.name ?? row.code ?? "").trim();
    })
    .filter(Boolean);
}

function serviceName(row) {
  return row?.service_name ?? row?.serviceName ?? "";
}

function statusName(row) {
  if (!row) return "";
  const name = String(row?.status_name ?? row?.statusName ?? "").trim();
  return name || "申請中";
}

/** Map API / session user shape to submitted page summary. */
function buildSubmittedSummaryFromUser(user, serviceId) {
  const kind = Number(serviceId) === 1 ? "repair" : "pet";
  const svc = serviceRowForApply(user, serviceId);
  const skills = Array.isArray(svc?.skills) ? svc.skills : [];
  const areas = areaLabels(user);
  const idCard = user?.identity_card;

  if (kind === "repair") {
    const selectable = skills.filter((row) => row?.content);
    return {
      kind,
      category: serviceName(svc) || "維修安裝服務",
      statusName: statusName(svc),
      serviceCount: selectable.length,
      serviceLabels: selectable.map((row) => row.content).join("、"),
      regionCount: areas.length,
      regionLabels: areas.join("、"),
      applicantName: String(user?.name ?? "").trim(),
      idUploaded: Boolean(idCard?.front && idCard?.back),
      licenseFilled: Array.isArray(user?.certificates)
        ? user.certificates.length
        : 0,
      licenseMax: 3,
      photoCount: existingExtraInfoFor(user, 1).length,
    };
  }

  const visitSkills = skillsByTitleHint(skills, "上客人");
  const boardingSkills = skillsByTitleHint(skills, "去你屋");
  const sizeSkills = skillsByTitleHint(skills, "體型");
  const capSkills = skillsByTitleHint(skills, "最多接");
  const visitCount = visitSkills.length + boardingSkills.length;
  const boardingCap = capSkills[0]?.content ?? null;
  const boardingSelected = boardingSkills.length > 0;

  return {
    kind,
    category: serviceName(svc) || "寵物服務",
    statusName: statusName(svc),
    serviceCount: visitCount,
    serviceLabels: [...visitSkills, ...boardingSkills]
      .map((row) => row.content)
      .filter(Boolean)
      .join("、"),
    regionCount: areas.length,
    regionLabels: areas.join("、"),
    sizeCount: sizeSkills.length,
    sizeLabels: sizeSkills.map((row) => row.content).join("、"),
    boardingCap: boardingSelected ? boardingCap : null,
    boardingPickup: null,
    applicantName: String(user?.name ?? "").trim(),
    idUploaded: Boolean(idCard?.front && idCard?.back),
    boardingLicenseUploaded: boardingSelected
      ? Array.isArray(user?.certificates) && user.certificates.length > 0
      : null,
    certificateCount: Array.isArray(user?.certificates)
      ? user.certificates.length
      : 0,
    photoCount: existingExtraInfoFor(user, 2).length,
    personalIntro: introductionFor(user, 2),
  };
}

const STEP_PENDING = [
  { n: "1", label: "提交申請", state: "active" },
  { n: "2", label: "審批中", state: "upcoming" },
  { n: "3", label: "未驗證", state: "upcoming" },
];

const STEP_IN_REVIEW = [
  { n: "1", label: "提交申請", state: "done" },
  { n: "2", label: "審批中", state: "active" },
  { n: "3", label: "未驗證", state: "upcoming" },
];

const STEP_ENABLED = [
  { n: "1", label: "提交申請", state: "done" },
  { n: "2", label: "審批中", state: "done" },
  { n: "3", label: "已驗證", state: "active" },
];

function summaryHasApplication(summary) {
  if (!summary) return false;
  if (summary.statusName === "申請中" || summary.statusName === "啟用") {
    return true;
  }
  return (
    Number(summary.serviceCount) > 0 ||
    Number(summary.regionCount) > 0 ||
    summary.idUploaded === true
  );
}

/** 摘要頁步驟條（與下方摘要同一來源；summary 優先） */
export function buildApplySubmittedStepperSteps(session, serviceId, summary) {
  if (summaryHasApplication(summary)) {
    return summary?.statusName === "啟用" ? STEP_ENABLED : STEP_IN_REVIEW;
  }

  const row =
    serviceRowForApply(session?.profile, serviceId) ??
    serviceRowFromList(session?.profile?.services, serviceId);
  if (!row) {
    return session?.applySubmitMessage ? STEP_IN_REVIEW : STEP_PENDING;
  }

  const status =
    row.status != null && Number.isFinite(Number(row.status))
      ? Number(row.status)
      : 1;
  const name = statusName(row);
  if (status === 2 || name === "啟用") return STEP_ENABLED;
  return STEP_IN_REVIEW;
}

/**
 * 申請表單步驟條（`/apply/pet`、`/apply/repair`，含 `?edit=1`）。
 * 只看 profile `services` 裡同一個 service id：1 申請中 → 審批中；2 啟用 → 已驗證；
 * 無紀錄／其他（例如 3 停用、重新申請）→ 提交申請。
 */
export function buildApplyFormStepperSteps(session, serviceId) {
  const application = serviceApplicationFromProfile(
    session?.profile,
    serviceId,
  );
  if (application?.status === 2) return STEP_ENABLED;
  if (application?.status === 1) return STEP_IN_REVIEW;
  return STEP_PENDING;
}

export function buildSubmittedSummaryFromSession(session, serviceId) {
  const user = session?.profile;
  if (!user) return null;
  const summary = buildSubmittedSummaryFromUser(user, serviceId);
  if (session?.applySubmitMessage) {
    summary.message = session.applySubmitMessage;
  } else if (summary.statusName === "申請中") {
    summary.message = "申請審批中";
  } else if (summary.statusName === "啟用") {
    summary.message = "服務已啟用";
  } else {
    summary.message = "申請已提交";
  }
  return summary;
}

/** 提交成功：用 API `data.user` 更新 session，供提交成功页读取（不用 sessionStorage）。 */
export function primeSessionAfterApply(currentSession, apiResult, serviceId) {
  const user = apiResult?.data?.user;
  const parsed = sessionFromProfileResponse({
    status: true,
    data: { user },
  });
  const next = {
    ...(currentSession?.authenticated ? currentSession : {}),
    ...parsed,
    phone: currentSession?.phone ?? parsed.phone,
    applySubmitMessage: apiResult?.message ?? "申請已提交",
    lastAppliedServiceId: Number(serviceId),
  };
  primeSessionCache(next);
  return next;
}

/* ! ----------------------------- */
/* ! Form Catalog — skills API → 維修分組 / 寵物服務區塊與選項 */
/* ! ----------------------------- */

function skillById(services, skillId) {
  if (!Array.isArray(services)) return null;
  return services.find((row) => Number(row?.id) === skillId) ?? null;
}

function normalizeSkillItem(raw) {
  if (typeof raw === "string") {
    return { content: raw.trim(), isNeedCert: false };
  }
  if (!raw || typeof raw !== "object") return null;
  const content = String(raw.content ?? raw.name ?? "").trim();
  if (!content) return null;
  return {
    content,
    isNeedCert: raw.is_need_cert === true,
    isNeedAddress:
      raw.is_need_address === true ||
      raw.is_need_address === 1 ||
      raw.is_need_address === "1" ||
      raw.is_need_address === "true",
  };
}

function normalizeSkillGroup(group) {
  if (!group || typeof group !== "object") return null;
  const title = String(group.title ?? "").trim();
  const items = Array.isArray(group.items)
    ? group.items.map(normalizeSkillItem).filter(Boolean)
    : [];
  if (!title || items.length === 0) return null;
  return { title, items };
}

function normalizeSkillGroups(groups) {
  if (!Array.isArray(groups)) return [];
  return groups.map(normalizeSkillGroup).filter(Boolean);
}

function findGroup(groups, hint) {
  const needle = String(hint ?? "").trim();
  if (!needle) return null;
  return (
    groups.find((group) => group.title.includes(needle)) ??
    groups.find((group) => needle.includes(group.title)) ??
    null
  );
}

/** Service id 1 — grouped pills for repair apply form. */
export function repairServiceGroupsFromSkills(services) {
  const repair = skillById(services, 1);
  const groups = normalizeSkillGroups(repair?.groups);
  if (groups.length === 0) {
    return REPAIR_SERVICE_GROUPS_FALLBACK.map((group) => ({
      title: group.title,
      items: group.items.map((content) => ({ content, isNeedCert: false })),
    }));
  }
  return groups;
}

const PET_SIZE_FALLBACK = ["小型/貓", "中型狗", "大型狗"];
const PET_BOARDING_CAP_FALLBACK = ["一隻", "兩隻", "三隻+"];

/** Service id 2 — sections for pet apply form. */
export function petApplyCatalogFromSkills(services) {
  const pet = skillById(services, 2);
  const groups = normalizeSkillGroups(pet?.groups);

  const visitGroup =
    findGroup(groups, "上客人") ??
    (groups[0]
      ? { title: groups[0].title, items: groups[0].items }
      : {
          title: "你上客人屋企",
          items: PET_VISIT_SERVICES_FALLBACK.map((content) => ({
            content,
            isNeedCert: false,
          })),
        });

  const boardingGroup = findGroup(groups, "去你屋") ?? {
    title: "寵物去你屋",
    items: [{ content: "寄宿服務", isNeedCert: true }],
  };

  const sizeGroup = findGroup(groups, "體型") ?? {
    title: "可接受寵物體型",
    items: PET_SIZE_FALLBACK.map((content) => ({ content, isNeedCert: false })),
  };

  const capGroup = findGroup(groups, "最多接") ?? {
    title: "寄宿同時最多接幾多",
    items: PET_BOARDING_CAP_FALLBACK.map((content) => ({
      content,
      isNeedCert: false,
    })),
  };

  const visitContents = visitGroup.items.map((item) => item.content);
  const boardingItem = boardingGroup.items.find((item) =>
    item.content.includes("寄宿"),
  ) ??
    boardingGroup.items[0] ?? { content: "寄宿服務", isNeedCert: true };

  return {
    visitGroup,
    boardingGroup: { ...boardingGroup, primary: boardingItem },
    sizeGroup,
    capGroup,
    visitServices: visitContents,
    boardingService: boardingItem.content,
    boardingNeedsCert: boardingItem.isNeedCert,
    petSizes: sizeGroup.items.map((item) => item.content),
    boardingCaps: capGroup.items.map((item) => item.content),
  };
}

/* ! ----------------------------- */
/* ! Form Session — 從 session.profile 讀基本資料（共用於預填） */
/* ! ----------------------------- */

function regionLabel(item) {
  if (typeof item === "string") return item.trim();
  if (!item || typeof item !== "object") return "";
  return String(item.name ?? item.label ?? item.title ?? "").trim();
}

function formatDateBirthForForm(raw) {
  if (raw == null || raw === "") return "";
  const s = String(raw).trim();
  const match = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!match) return s;
  const month = match[2].padStart(2, "0");
  const day = match[3].padStart(2, "0");
  return `${match[1]}/${month}/${day}`;
}

function globalRegionRows(global) {
  const raw = global?.regions ?? global?.region;
  return Array.isArray(raw) ? raw : [];
}

/** Profile `service_area` → region codes for apply form (`HK`, `KLN`, …). */
function regionsFromProfile(profile, global) {
  const areas = profile?.service_area;
  if (!Array.isArray(areas) || areas.length === 0) return [];

  const rows = globalRegionRows(global);
  const mapped = [];

  for (const entry of areas) {
    const raw =
      entry != null && typeof entry === "object"
        ? String(entry.code ?? entry.name ?? "").trim()
        : String(entry ?? "").trim();
    if (!raw) continue;

    const byCode = rows.find((row) => String(row?.code ?? "") === raw);
    if (byCode?.code) {
      mapped.push(String(byCode.code));
      continue;
    }
    const byName = rows.find(
      (row) => regionLabel(row) === raw || String(row?.name ?? "") === raw,
    );
    if (byName?.code) {
      mapped.push(String(byName.code));
      continue;
    }
    mapped.push(raw);
  }

  return [...new Set(mapped)];
}

/** Name / phone / dob / company / regions / avatars from session profile (API user). */
export function applyBasicFieldsFromSession(session, global) {
  const profile = session?.profile;
  const digits = String(session?.phone ?? profile?.phone ?? "").replace(
    /\D/g,
    "",
  );
  const localPhone = digits.length > 8 ? digits.slice(-8) : digits;

  return {
    name: profile?.name ?? "",
    phone: localPhone.length === 8 ? formatPhoneDisplay(localPhone) : "",
    dob: formatDateBirthForForm(profile?.date_birth ?? ""),
    company:
      profile?.company_name != null ? String(profile.company_name).trim() : "",
    region: regionsFromProfile(profile, global),
    /* v1.13：申請中的地址優先，否則用 user.address */
    address: String(
      profile?.application?.address ?? profile?.address ?? "",
    ).trim(),
    profilePreview: String(profile?.profile_image ?? "").trim(),
    profileFile: null,
    idFrontPreview: String(profile?.identity_card?.front ?? "").trim(),
    idFrontFile: null,
    idBackPreview: String(profile?.identity_card?.back ?? "").trim(),
    idBackFile: null,
  };
}

/* ! ----------------------------- */
/* ! API v1.7 / v1.8 — 按服務的證書、過往工作相片、個人簡介 */
/* ! ----------------------------- */

const APPLY_SERVICE_TYPE = { 1: "repair", 2: "pet" };

/** 已有申請中的服務（v1.7：申請中可再提交修改）→ 才需要 keep 欄位 */
function hasPendingApplication(profile) {
  return (profile?.services ?? []).some((row) => Number(row?.status) === 1);
}

function existingCertificatesFor(profile, serviceId) {
  const type = APPLY_SERVICE_TYPE[serviceId];
  const pending = (profile?.services ?? []).some(
    (row) =>
      Number(row?.service) === Number(serviceId) && Number(row?.status) === 1,
  );
  const app = profile?.application?.certificates?.[type];
  if (pending && Array.isArray(app)) return app;
  const list = Array.isArray(profile?.certificates) ? profile.certificates : [];
  return list.filter(
    (c) => c?.service == null || Number(c.service) === Number(serviceId),
  );
}

function existingExtraInfoFor(profile, serviceId) {
  const type = APPLY_SERVICE_TYPE[serviceId];
  const keep = profile?.application?.extra_info_keep?.[type];
  if (Array.isArray(keep)) return keep;
  const list = profile?.extra_info?.[type];
  return Array.isArray(list) ? list : [];
}

function introductionFor(profile, serviceId) {
  const row = profile?.services?.find(
    (e) => Number(e?.service) === Number(serviceId),
  );
  const app = profile?.application?.introduction;
  return String(
    row?.introduction ??
      app?.[String(serviceId)] ??
      profile?.introduction ??
      profile?.remark ??
      "",
  ).trim();
}

function certImage(c) {
  return String(c?.url ?? c?.image ?? "").trim();
}

/* ! ----------------------------- */
/* ! Form Initial State — 表單初始值：已申請預填 vs 新申請空技能 */
/* ! ----------------------------- */

function skillsForService(profile, serviceId) {
  const row = profile?.services?.find(
    (entry) => Number(entry?.service) === Number(serviceId),
  );
  return Array.isArray(row?.skills) ? row.skills : [];
}

function skillsWithTitleHint(skills, hint) {
  return skills.filter((row) => String(row?.title ?? "").includes(hint));
}

const boardingPickupOptions = ["可以提供", "唔提供"];

export function petFormFromSession(session, catalog, global) {
  const basics = applyBasicFieldsFromSession(session, global);
  const profile = session?.profile;
  const skills = skillsForService(profile, 2);
  const allPetCerts = existingCertificatesFor(profile, 2);
  const { visitGroup, boardingGroup, sizeGroup, capGroup, boardingService } =
    catalog;

  const visitPool = new Set(visitGroup?.items?.map((i) => i.content) ?? []);
  const boardingPool = new Set(
    boardingGroup?.items?.map((i) => i.content) ?? [boardingService],
  );

  const selectedServices = skills
    .map((row) => row?.content)
    .filter(
      (content) =>
        content && (visitPool.has(content) || boardingPool.has(content)),
    );

  const sizes = skillsWithTitleHint(skills, "體型")
    .map((row) => row.content)
    .filter(Boolean);
  const boardingCap =
    skillsWithTitleHint(skills, "最多接").find((row) => row?.content)
      ?.content ?? "";
  /* 有揀寄宿：第一張寵物證書放「動物寄養所牌照」，其餘放「其他相關證書」 */
  const boardingCertFirst =
    selectedServices.includes(boardingService) && allPetCerts.length > 0;
  const petCerts = boardingCertFirst ? allPetCerts : [];
  const otherPetCerts = boardingCertFirst ? allPetCerts.slice(1) : allPetCerts;

  return {
    ...basics,
    services: [...new Set(selectedServices)],
    sizes: [...new Set(sizes)],
    boardingCap,
    boardingPickup: boardingPickupOptions[0],
    boardingLicensePreview: petCerts[0] ? certImage(petCerts[0]) : "",
    boardingLicenseFile: null,
    boardingLicenseNo: String(petCerts[0]?.license_name ?? "").trim(),
    boardingLicenseExpiry: "",
    boardingExistingId: petCerts[0]?.id ?? null,
    certificates: otherPetCerts.map((c, i) => ({
      id: i + 1,
      name: String(c?.license_name ?? "").trim(),
      photoPreview: certImage(c),
      uploadedAt: "",
      existingId: c?.id ?? null,
    })),
    projectPhotos: existingExtraInfoFor(profile, 2).map((url, i) => ({
      id: i + 1,
      preview: url,
      existingUrl: url,
    })),
    personalIntro: introductionFor(profile, 2),
    agree: false,
    error: "",
    dobError: "",
    dobCalendarOpen: false,
    nextCertId: otherPetCerts.length + 1,
    nextProjectPhotoId: existingExtraInfoFor(profile, 2).length + 1,
  };
}

export function repairFormFromSession(session, serviceGroups, global) {
  const basics = applyBasicFieldsFromSession(session, global);
  const profile = session?.profile;
  const skills = skillsForService(profile, 1);
  const repairCerts = existingCertificatesFor(profile, 1);
  const allowed = new Set();
  for (const group of serviceGroups) {
    for (const raw of group.items ?? []) {
      const label =
        typeof raw === "string" ? raw : String(raw?.content ?? "").trim();
      if (label) allowed.add(label);
    }
  }
  const services = skills
    .map((row) => row?.content)
    .filter((content) => content && allowed.has(content));

  return {
    ...basics,
    services: [...new Set(services)],
    licenses: repairCerts.length
      ? repairCerts.map((c, i) => ({
          id: i + 1,
          name: String(c?.license_name ?? "").trim(),
          years:
            c?.years_of_experience != null ? String(c.years_of_experience) : "",
          photoPreview: certImage(c),
          photoFile: null,
          existingId: c?.id ?? null,
        }))
      : [{ id: 1, name: "", years: "", photoPreview: "", photoFile: null }],
    projectPhotos: existingExtraInfoFor(profile, 1).map((url, i) => ({
      id: i + 1,
      preview: url,
      existingUrl: url,
    })),
    personalIntro: introductionFor(profile, 1),
    agree: false,
    error: "",
    dobError: "",
    nextLicenseId: Math.max(repairCerts.length + 1, 3),
    nextProjectPhotoId: existingExtraInfoFor(profile, 1).length + 1,
    dobCalendarOpen: false,
  };
}

export function shouldPrefillExistingApplication(session, serviceId) {
  const application = serviceApplicationFromProfile(
    session?.profile,
    serviceId,
  );
  return application?.status === 1 || application?.status === 2;
}

/** 新申請：只帶 profile 基本資料，技能不預選。 */
export function emptyPetFormFromSession(session, catalog, global) {
  const filled = petFormFromSession(session, catalog, global);
  return {
    ...filled,
    services: [],
    sizes: [],
    boardingCap: "",
  };
}

export function emptyRepairFormFromSession(session, serviceGroups, global) {
  const filled = repairFormFromSession(session, serviceGroups, global);
  return { ...filled, services: [] };
}

/* ! ----------------------------- */
/* ! Skill JSON — multipart 欄位 skill（與後端約定格式） */
/* ! ----------------------------- */

function itemLabel(item) {
  return typeof item === "string" ? item : String(item?.content ?? "").trim();
}

/** 新格式 `skill`：`[{"service":1,"content":[{"title","content"},…]}]` */
export function buildRepairSkillJson(serviceGroups, selectedServices) {
  const picked = new Set(selectedServices);
  const content = [];
  for (const group of serviceGroups) {
    const title = String(group?.title ?? "").trim();
    if (!title) continue;
    for (const raw of group.items ?? []) {
      const label = itemLabel(raw);
      if (!label || !picked.has(label)) continue;
      content.push({ title, content: label });
    }
  }
  return JSON.stringify([{ service: 1, content }]);
}

export function buildPetSkillJson(catalog, form) {
  const content = [];
  const { visitGroup, boardingGroup, sizeGroup, capGroup, boardingService } =
    catalog;
  const selected = new Set(form.services ?? []);

  for (const label of selected) {
    if (visitGroup?.items?.some((row) => row.content === label)) {
      content.push({ title: visitGroup.title, content: label });
    } else if (label === boardingService) {
      content.push({ title: boardingGroup.title, content: label });
    }
  }
  for (const label of form.sizes ?? []) {
    content.push({ title: sizeGroup.title, content: label });
  }
  if (selected.has(boardingService) && form.boardingCap) {
    content.push({ title: capGroup.title, content: form.boardingCap });
  }
  return JSON.stringify([{ service: 2, content }]);
}

/** v1.13：選中的技能項有 is_need_address 時，address 必填 */
export function petSelectionNeedsAddress(catalog, form) {
  if (!catalog) return false;
  const { visitGroup, boardingGroup, sizeGroup, capGroup, boardingService } =
    catalog;
  const services = form?.services ?? [];
  const picked = [
    [visitGroup, services],
    [boardingGroup, services],
    [sizeGroup, form?.sizes ?? []],
    [capGroup, services.includes(boardingService) ? [form?.boardingCap] : []],
  ];
  return picked.some(([group, labels]) =>
    (group?.items ?? []).some(
      (item) => item?.isNeedAddress && labels.includes(item.content),
    ),
  );
}

export function repairSelectionNeedsAddress(serviceGroups, selectedServices) {
  const picked = new Set(selectedServices ?? []);
  return (serviceGroups ?? []).some((group) =>
    (group.items ?? []).some(
      (raw) => raw?.isNeedAddress && picked.has(itemLabel(raw)),
    ),
  );
}

export function repairSelectionNeedsCertificate(
  serviceGroups,
  selectedServices,
) {
  const picked = new Set(selectedServices);
  for (const group of serviceGroups) {
    for (const raw of group.items ?? []) {
      const label = itemLabel(raw);
      if (!label || !picked.has(label)) continue;
      if (raw?.isNeedCert) return true;
    }
  }
  return false;
}

/* ! ----------------------------- */
/* ! Validation Error Messages — 校驗失敗時 form.error 文案 */
/* ! ----------------------------- */
export const APPLY_ERRORS = {
  name: "請填寫姓名。",
  phone: "請輸入 8 位電話號碼。",
  profileImage: "請上載個人相片。",
  idCards: "請上載香港身份證正面同背面。",
  idCardsResubmit: "請重新上載香港身份證正面同背面。",
  agree: "請先同意服務條款及私隱政策。",
  petRegion: "請揀主要服務地區。",
  address: "請填寫地址。",
  petServices: "請揀至少一項寵物服務。",
  petSizes: "請揀可接受體型。",
  repairRegion: "請揀主要服務地區。",
  repairServices: "請揀至少一項服務。",
  boardingCap: "請揀寄宿同時最多接幾多隻。",
  boardingLicense: "提供寄宿服務須上載動物寄養所牌照。",
  boardingLicenseNo: "提供寄宿服務須填寫牌照號碼。",
  boardingLicenseExpiry: "請輸入有效的牌照到期日（YYYY/MM/DD）。",
  repairCert: "所選服務須上載相關證書或牌照。",
  boardingCertUpload: "寄宿服務須上載動物寄養所牌照。",
  personalIntro: "請填寫個人簡介（30–300 字）。",
};

/* ! ----------------------------- */
/* ! Apply Required — 必填速查（form 欄位 ↔ multipart key） */
/* ! ----------------------------- */
export const APPLY_REQUIRED = {
  /** 每次提交（寵物／維修） */
  always: ["name", "phone", "agree"],
  /** shouldSendApplyBasicFields(session) 時才驗證並送 multipart */
  basic: [
    { form: "dob", key: "date_birth" },
    { form: "region", key: "service_area[]" },
    {
      form: ["idFrontPreview", "idBackPreview"],
      key: ["identity_card_front", "identity_card_back"],
    },
    { form: ["profilePreview", "profileFile"], key: "profile_image" },
    { form: "name", key: "name" },
    { form: "company", key: "company_name", optional: true },
  ],
  /** 頭像必填條件（見 isProfileImageRequired） */
  profileImageWhen: ["shouldSendApplyBasicFields", "isProfileImageRequired"],
  pet: ["region", "services", "sizes"],
  petBoarding: [
    {
      form: "boardingCap",
      when: "boardingSelected",
      note: "skill capGroup.title",
    },
    {
      form: ["boardingLicensePreview", "boardingLicenseFile"],
      key: "certificate",
      when: "boardingNeedsCert",
    },
    {
      form: "boardingLicenseNo",
      key: "license_name",
      when: "boardingNeedsCert",
    },
    { form: "boardingLicenseExpiry", when: "boardingNeedsCert" },
  ],
  repair: ["region", "services"],
  repairCert: {
    when: "repairSelectionNeedsCertificate",
    form: "licenses (photoPreview / photoFile)",
    key: "certificate",
  },
  /** 每次 POST 必帶的 multipart 欄位 */
  submitKeys: ["skill"],
};

/* ! ----------------------------- */
/* ! Multipart Helpers — FormData：何時送基本資料、檔案、地區[] */
/* ! 頁面填表用 setForm；提交用 new FormData() + append（有值才帶） */
/* ! ----------------------------- */
export function shouldSendApplyBasicFields(session) {
  if (session?.profile?.need_basic_info === true) return true;
  const services = session?.profile?.services;
  return !Array.isArray(services) || services.length === 0;
}

function isProfileImageRequired(session) {
  if (shouldSendApplyBasicFields(session)) return true;
  const url = String(session?.profile?.profile_image ?? "").trim();
  return !url;
}

function hasProfileImageCandidate(form) {
  if (form?.profileFile instanceof File) return true;
  return Boolean(String(form?.profilePreview ?? "").trim());
}

export async function fileFromPreview(preview, filename, storedFile) {
  if (storedFile instanceof File) return storedFile;
  if (!preview) return null;
  try {
    const res = await fetch(preview);
    const blob = await res.blob();
    const type = blob.type || "image/jpeg";
    return new File([blob], filename, { type });
  } catch {
    return null;
  }
}

/**
 * 過往工作相片（v1.7）：新相片 → extra_info_files[pet|repair][]；
 * 已有相片（existingUrl）→ 修改申請時用 extra_info_keep[type][] 列出保留的 url。
 */
async function appendProjectPhotosToFormData(
  formData,
  projectPhotos,
  type,
  sendKeep,
) {
  const rows = Array.isArray(projectPhotos) ? projectPhotos : [];
  const keep = [];
  let index = 0;
  for (const row of rows) {
    if (row?.existingUrl && !(row?.photoFile instanceof File)) {
      keep.push(row.existingUrl);
      continue;
    }
    const file = await fileFromPreview(
      row?.preview,
      `extra_info_${index + 1}.jpg`,
      row?.photoFile,
    );
    if (!file) continue;
    formData.append(`extra_info_files[${type}][]`, file);
    index += 1;
  }
  if (!sendKeep) return;
  if (keep.length === 0) formData.append(`extra_info_keep[${type}][]`, "");
  for (const url of keep) formData.append(`extra_info_keep[${type}][]`, url);
}

/**
 * 證書（v1.8）：新檔 → certificate[type][]，牌照名稱／年資按次序對齊；
 * 已有證書（existingId，未換圖）→ 修改申請時用 certificate_keep[type][] 保留。
 */
async function appendCertificatesToFormData(formData, rows, type, sendKeep) {
  const keep = [];
  let index = 0;
  for (const row of rows) {
    if (
      row?.existingId != null &&
      !(row?.photoFile instanceof File) &&
      row?.photoPreview
    ) {
      keep.push(row.existingId);
      continue;
    }
    /* 已有證書但沒有 id（例如已啟用服務）：不重傳，後端保留原證書 */
    if (
      /^https?:/.test(String(row?.photoPreview ?? "")) &&
      !(row?.photoFile instanceof File)
    ) {
      continue;
    }
    const file = await fileFromPreview(
      row?.photoPreview,
      `certificate_${index + 1}.jpg`,
      row?.photoFile,
    );
    if (!file) continue;
    formData.append(`certificate[${type}][]`, file);
    formData.append(`license_name[${type}][]`, String(row?.name ?? "").trim());
    formData.append(
      `years_of_experience[${type}][]`,
      String(row?.years ?? "").replace(/\D/g, ""),
    );
    index += 1;
  }
  if (!sendKeep) return;
  if (keep.length === 0) formData.append(`certificate_keep[${type}][]`, "");
  for (const id of keep)
    formData.append(`certificate_keep[${type}][]`, String(id));
}

/** 寵物表單的證書：寄宿牌照 + 其他相關證書 */
function petCertificateRows(form) {
  const rows = [];
  if (form.boardingLicensePreview || form.boardingLicenseFile) {
    rows.push({
      name: form.boardingLicenseNo,
      photoPreview: form.boardingLicensePreview,
      photoFile: form.boardingLicenseFile,
      existingId: form.boardingExistingId ?? null,
    });
  }
  for (const cert of form.certificates ?? []) {
    if (cert?.photoFile || cert?.photoPreview) {
      rows.push({ ...cert, name: cert.name || cert.license_name });
    }
  }
  return rows;
}

export function dobToApiDate(dob) {
  const s = String(dob ?? "").trim();
  const m = s.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  if (!m) return s;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

export async function appendProfileImageField(
  formData,
  form,
  { required = false } = {},
) {
  const profile = await fileFromPreview(
    form.profilePreview,
    "profile.jpg",
    form.profileFile,
  );
  if (profile) {
    formData.append("profile_image", profile);
    return true;
  }
  if (required) throw new Error(APPLY_ERRORS.profileImage);
  return false;
}

/* ! ----------------------------- */
/* ! Form Validation — 提交前檢查；失敗 return { ok:false, message } */
/* ! 由 applyShared submit() 顯示在表單 error（寵物 validatePet / 維修 validateRepair） */
/* ! ----------------------------- */

function fail(message, extra = {}) {
  return { ok: false, message, ...extra };
}

export function firstLicenseWithUpload(licenses) {
  if (!Array.isArray(licenses)) return null;
  return (
    licenses.find((row) => row?.photoFile instanceof File) ??
    licenses.find((row) => row?.photoPreview) ??
    null
  );
}

function validateApplyBasicSection(session, form) {
  if (isProfileImageRequired(session) && !hasProfileImageCandidate(form)) {
    return fail(APPLY_ERRORS.profileImage);
  }
  if (!String(form?.name ?? "").trim()) {
    return fail(APPLY_ERRORS.name);
  }
  const digits = String(form?.phone ?? "").replace(/\s/g, "");
  if (!/^\d{8}$/.test(digits)) {
    return fail(APPLY_ERRORS.phone);
  }
  if (shouldSendApplyBasicFields(session)) {
    const dobCheck = validateDob(form.dob);
    if (!dobCheck.ok) {
      return fail(dobCheck.message, { dobError: dobCheck.message });
    }
  }
  return { ok: true };
}

function validateApplyIdSection(session, form) {
  if (!shouldSendApplyBasicFields(session)) return { ok: true };
  if (form.idFrontPreview && form.idBackPreview) return { ok: true };
  return fail(APPLY_ERRORS.idCards);
}

function validateAgree(form) {
  if (!form.agree) return fail(APPLY_ERRORS.agree);
  return { ok: true };
}

export const APPLY_PERSONAL_INTRO_MIN = 30;
export const APPLY_PERSONAL_INTRO_MAX = 300;

/* ! shared：基本資料、身份證、簡介、同意條款 — validateApplyBasicSection 等 */

function validateApplyPersonalIntro(form) {
  const len = String(form.personalIntro ?? "").trim().length;
  if (len < APPLY_PERSONAL_INTRO_MIN || len > APPLY_PERSONAL_INTRO_MAX) {
    return fail(APPLY_ERRORS.personalIntro);
  }
  return { ok: true };
}

/* ! pet — /apply/pet */

export function validatePetApplyForm(session, form, catalog) {
  const basic = validateApplyBasicSection(session, form);
  if (!basic.ok) return basic;

  if (!form.region?.length) return fail(APPLY_ERRORS.petRegion);
  if (
    petSelectionNeedsAddress(catalog, form) &&
    !String(form.address ?? "").trim()
  ) {
    return fail(APPLY_ERRORS.address);
  }
  if (!form.services?.length) return fail(APPLY_ERRORS.petServices);
  if (!form.sizes?.length) return fail(APPLY_ERRORS.petSizes);

  const boardingSelected = form.services.includes(catalog.boardingService);
  if (boardingSelected && !form.boardingCap) {
    return fail(APPLY_ERRORS.boardingCap);
  }

  let check = validateApplyPersonalIntro(form);
  if (!check.ok) return check;
  check = validateApplyIdSection(session, form);
  if (!check.ok) return check;

  if (boardingSelected && catalog.boardingNeedsCert) {
    if (!form.boardingLicensePreview && !form.boardingLicenseFile) {
      return fail(APPLY_ERRORS.boardingLicense);
    }
    if (!String(form.boardingLicenseNo ?? "").trim()) {
      return fail(APPLY_ERRORS.boardingLicenseNo);
    }
    const keptExisting =
      form.boardingExistingId != null &&
      !(form.boardingLicenseFile instanceof File);
    if (!(keptExisting && !String(form.boardingLicenseExpiry ?? "").trim())) {
      const expiryCheck = validateDob(form.boardingLicenseExpiry);
      if (!expiryCheck.ok) {
        return fail(APPLY_ERRORS.boardingLicenseExpiry);
      }
    }
  }

  return validateAgree(form);
}

/* ! repair — /apply/repair */

export function validateRepairApplyForm(session, form, serviceGroups) {
  const basic = validateApplyBasicSection(session, form);
  if (!basic.ok) return basic;

  if (!form.region?.length) return fail(APPLY_ERRORS.repairRegion);
  if (
    repairSelectionNeedsAddress(serviceGroups, form.services) &&
    !String(form.address ?? "").trim()
  ) {
    return fail(APPLY_ERRORS.address);
  }
  if (!form.services?.length) return fail(APPLY_ERRORS.repairServices);

  let check = validateApplyPersonalIntro(form);
  if (!check.ok) return check;
  check = validateApplyIdSection(session, form);
  if (!check.ok) return check;

  if (repairSelectionNeedsCertificate(serviceGroups, form.services)) {
    const license = firstLicenseWithUpload(form.licenses);
    if (!license?.photoPreview && !license?.photoFile) {
      return fail(APPLY_ERRORS.repairCert);
    }
  }

  return validateAgree(form);
}

export function assertPetApplyForm(session, form, catalog) {
  const result = validatePetApplyForm(session, form, catalog);
  if (!result.ok) throw new Error(result.message);
}

export function assertRepairApplyForm(session, form, serviceGroups) {
  const result = validateRepairApplyForm(session, form, serviceGroups);
  if (!result.ok) throw new Error(result.message);
}

/* ! ----------------------------- */
/* ! Submit — submitPet/RepairApplication → apply_third_parties */
/* ! ----------------------------- */

function appendServiceAreas(formData, regionCodes) {
  for (const code of regionCodes ?? []) {
    const value = String(code ?? "").trim();
    if (value) formData.append("service_area[]", value);
  }
}

async function appendApplyBasicFields(formData, session, form) {
  if (form.address?.trim()) {
    formData.append("address", form.address.trim());
  }
  const sendBasic = shouldSendApplyBasicFields(session);
  if (!sendBasic) {
    if (form.profileFile instanceof File) {
      await appendProfileImageField(formData, form, { required: true });
    }
    return;
  }

  formData.append("name", form.name.trim());
  if (form.company?.trim()) {
    formData.append("company_name", form.company.trim());
  }
  const dob = dobToApiDate(form.dob);
  if (dob) formData.append("date_birth", dob);
  appendServiceAreas(formData, form.region);

  const idFront = await fileFromPreview(
    form.idFrontPreview,
    "identity_card_front.jpg",
    form.idFrontFile,
  );
  const idBack = await fileFromPreview(
    form.idBackPreview,
    "identity_card_back.jpg",
    form.idBackFile,
  );
  if (!idFront || !idBack) {
    throw new Error(APPLY_ERRORS.idCardsResubmit);
  }
  formData.append("identity_card_front", idFront);
  formData.append("identity_card_back", idBack);
  await appendProfileImageField(formData, form, { required: true });
}

/* ! repair — /apply/repair */

export async function submitRepairApplication({
  session,
  form,
  serviceGroups,
}) {
  try {
    assertRepairApplyForm(session, form, serviceGroups);
  } catch (err) {
    const message = err instanceof Error ? err.message : "申請提交失敗";
    return { status: false, message };
  }

  const skill = buildRepairSkillJson(serviceGroups, form.services);
  const sendKeep = hasPendingApplication(session?.profile);
  return submitApplyFormData(async (formData) => {
    formData.append("skill", skill);
    await appendApplyBasicFields(formData, session, form);

    await appendCertificatesToFormData(
      formData,
      form.licenses ?? [],
      "repair",
      sendKeep,
    );
    if (
      repairSelectionNeedsCertificate(serviceGroups, form.services) &&
      !formData.has("certificate[repair][]") &&
      !formData.has("certificate_keep[repair][]") &&
      !existingCertificatesFor(session?.profile, 1).length
    ) {
      throw new Error(APPLY_ERRORS.repairCert);
    }

    if (form.personalIntro?.trim()) {
      formData.append(
        "introduction",
        JSON.stringify({ 1: form.personalIntro.trim() }),
      );
    }
    await appendProjectPhotosToFormData(
      formData,
      form.projectPhotos,
      "repair",
      sendKeep,
    );
  });
}

/* ! pet — /apply/pet */

export async function submitPetApplication({ session, form, catalog }) {
  try {
    assertPetApplyForm(session, form, catalog);
  } catch (err) {
    const message = err instanceof Error ? err.message : "申請提交失敗";
    return { status: false, message };
  }

  const skill = buildPetSkillJson(catalog, form);
  const sendKeep = hasPendingApplication(session?.profile);
  return submitApplyFormData(async (formData) => {
    formData.append("skill", skill);
    await appendApplyBasicFields(formData, session, form);

    const boardingSelected = form.services?.includes(catalog.boardingService);
    await appendCertificatesToFormData(
      formData,
      petCertificateRows(form),
      "pet",
      sendKeep,
    );
    if (
      boardingSelected &&
      catalog.boardingNeedsCert &&
      !formData.has("certificate[pet][]") &&
      !formData.has("certificate_keep[pet][]") &&
      !existingCertificatesFor(session?.profile, 2).length
    ) {
      throw new Error(APPLY_ERRORS.boardingCertUpload);
    }

    if (form.personalIntro?.trim()) {
      formData.append(
        "introduction",
        JSON.stringify({ 2: form.personalIntro.trim() }),
      );
    }
    await appendProjectPhotosToFormData(
      formData,
      form.projectPhotos,
      "pet",
      sendKeep,
    );
  });
}

async function submitApplyFormData(appendFields) {
  const formData = new FormData();
  try {
    await appendFields(formData);
  } catch (err) {
    const message = err instanceof Error ? err.message : "申請提交失敗";
    return { status: false, message };
  }
  return apply_third_parties(formData);
}
