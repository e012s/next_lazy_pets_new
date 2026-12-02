const ALL_SERVICE = { id: "all", label: "全部服務" };

export const SERVICE_CATALOG_ALL_ONLY = [ALL_SERVICE];

export function serviceCatalogFromGlobal(global) {
  const skills = global?.skills;
  if (!Array.isArray(skills) || !skills.length) {
    return SERVICE_CATALOG_ALL_ONLY;
  }
  return [
    ALL_SERVICE,
    ...skills.map((skill) => ({
      id: skillIdToTabId(skill.id),
      label: String(skill.name ?? "").trim() || `服務 ${skill.id}`,
    })),
  ];
}

/** Tab ids enabled by `third_party_global.skills` (empty until `global` is loaded). */
export function serviceTabIdsFromGlobal(global) {
  const skills = global?.skills;
  if (!Array.isArray(skills) || !skills.length) return [];
  return skills.map((skill) => skillIdToTabId(skill.id));
}

/** `skills[].id` → chip tab id (`repair` / `pet` / numeric string). */
export function skillIdToTabId(skillId) {
  const n = Number(skillId);
  if (n === 1) return "repair";
  if (n === 2) return "pet";
  return String(skillId);
}

/** API `service` for a tab, from `third_party_global.skills` (`undefined` if tab not enabled). */
export function skillIdFromGlobal(global, tab) {
  const skills = global?.skills;
  if (!Array.isArray(skills) || !skills.length) return undefined;
  const found = skills.find((s) => skillIdToTabId(s.id) === tab);
  if (found) return Number(found.id);
  const asNum = Number(tab);
  if (Number.isFinite(asNum) && skills.some((s) => Number(s.id) === asNum)) return asNum;
  return undefined;
}