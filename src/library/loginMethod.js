import appConfig from "../../appconfig.json";

const CONTACT_LABELS = {
  phone: "手提電話",
  email: "電郵",
};

const PRESETS = {
  phone: { showToggle: false, methods: ["phone"], defaultMethod: "phone" },
  email: { showToggle: false, methods: ["email"], defaultMethod: "email" },
  phone_and_email: { showToggle: true, methods: ["phone", "email"], defaultMethod: "phone" },
};

/** From `appconfig.loginMethod` — controls new login/register contact UI. */
export function loginMethodConfig() {
  const key = String(appConfig.loginMethod ?? "phone_and_email").trim();
  const preset = PRESETS[key] ?? PRESETS.phone_and_email;
  return {
    ...preset,
    toggleOptions: preset.methods.map((id) => [id, CONTACT_LABELS[id]]),
  };
}