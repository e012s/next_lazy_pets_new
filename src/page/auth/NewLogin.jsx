"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import useAuthenticate from "@/actions/Authenticate";
import { loadSession, primeSessionCache } from "@/context/SessionContext";
import { navigate } from "@/library/navigation";
import { ensureMinLoadingMs } from "@/hooks/useUi";
import { FullPageLoadingGate } from "@/components/FullPageLoadingGate";
import NewLoginLoading from "./NewLoginLoading";
import { thirdPartyLoginForm } from "@/services/functionService";

/**
 * New login / register (Figma 875-13「Supplier Auth」). Shown when appconfig.useNewLogin = true.
 * Phone uses the same APIs as the old Login/Verification (send code → verify → loadSession → session.next).
 * Email is UI only for now (see the TODO stubs below).
 */

const IMG = "/images/newlogin";
const OTP_LENGTH = 6;
const RESEND_SECONDS = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const COPY = {
  phoneEmpty: "請輸入手提電話號碼",
  phoneInvalid: "請輸入 8 位數字嘅手提電話號碼",
  emailEmpty: "請輸入電郵地址",
  emailInvalid: "電郵格式不正確，例如 name@email.com",
  nameEmpty: "請輸入用戶名稱",
  agreeEmpty: "請先同意服務條款及私隱政策",
  codeEmpty: "請輸入 6 位數驗證碼",
  emailSoon: "電郵登入／註冊暫未開放，請先用手提電話",
};

/* ---------- Email (TODO: wire up when the email API is ready) ---------- */

/** TODO: email login — send a 6-digit code to `email`. Called with (email). */
async function loginWithEmail() {}

/** TODO: email register — send a code for `{ name, email }`. Called with ({ name, email }). */
async function registerWithEmail() {}

/* ---------- Helpers ---------- */

function phoneDigits(value) {
  return String(value ?? "").replace(/\D/g, "").slice(0, 8);
}

function phoneError(phone) {
  if (!phone) return COPY.phoneEmpty;
  if (phone.length !== 8) return COPY.phoneInvalid;
  return "";
}

function emailError(email) {
  if (!email.trim()) return COPY.emailEmpty;
  if (!EMAIL_RE.test(email.trim())) return COPY.emailInvalid;
  return "";
}

function displayPhone(phone) {
  return `+852 ${phone.slice(0, 4)} ${phone.slice(4)}`.trim();
}

function mmss(seconds) {
  const m = String(Math.floor(seconds / 60)).padStart(2, "0");
  const s = String(seconds % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/** One request at a time (state updates are async, so a double Enter/tap could slip through). */
function useBusy() {
  const lock = useRef(false);
  const [busy, setBusyState] = useState(false);
  function setBusy(value) {
    lock.current = value;
    setBusyState(value);
  }
  return [busy, setBusy, lock];
}

/* ---------- Pieces (Supplier/Auth components) ---------- */

/** f7-icons (Framework7 Icons font). `box` keeps the Figma glyph width so text does not move. */
const ICONS = {
  phone: ["device_phone_portrait", 16, 14],
  email: ["envelope_fill", 15, 14],
  user: ["person_fill", 15, 14],
  back: ["chevron_left", 15, 8],
  alert: ["exclamationmark_circle_fill", 15, 14],
  check: ["checkmark_alt", 56, 56],
  tick: ["checkmark_alt", 15, 15],
};

function Icon({ name, className = "" }) {
  const [glyph, size, box] = ICONS[name];
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center ${className}`} style={{ width: box, height: size }}>
      <i className="f7-icons" style={{ fontSize: size }}>{glyph}</i>
    </span>
  );
}

function ExpertPill() {
  return (
    <span className="rounded-[10px] bg-white px-2 py-[2px] text-[12px] leading-[17px] text-[#0091b2]">
      專家版
    </span>
  );
}

function Header({ title, subtitle, onBack }) {
  return (
    <header className="relative h-[208px] overflow-hidden bg-[#0091b2] text-white">
      <span className="absolute left-[250px] top-[-70px] size-[220px] rounded-full bg-white/[0.08]" />
      <span className="absolute left-[320px] top-[110px] size-[120px] rounded-full bg-white/[0.08]" />
      {onBack ? (
        <button type="button" onClick={onBack} className="absolute left-5 top-[30px] flex items-center gap-[6px] text-[14px] font-bold leading-[17px]">
          <Icon name="back" />
          返回
        </button>
      ) : (
        <div className="absolute left-5 top-6 flex items-center gap-2">
          <img src={`${IMG}/logo-sm.png`} alt="Lazy" className="h-8 w-[76px]" />
          <ExpertPill />
        </div>
      )}
      <div className="absolute left-5 top-24 flex flex-col gap-[6px]">
        <h1 className="text-[22px] font-bold leading-[26px]">{title}</h1>
        <p className="w-[300px] text-[14px] leading-[17px]">{subtitle}</p>
      </div>
    </header>
  );
}

function Field({ label, icon, prefix, error, ...input }) {
  return (
    <label className="flex w-full flex-col gap-[10px]">
      <span className="text-[14px] font-bold leading-[17px] text-[#4d5257]">{label}</span>
      <span
        className={`flex h-12 w-full items-center gap-[10px] rounded-lg border bg-white px-4 ${error ? "border-[#d95959]" : "border-[#c6ccd2]"}`}
      >
        <span className="flex w-[14px] justify-center text-[#8e9194]">
          <Icon name={icon} />
        </span>
        {prefix ? (
          <span className="flex items-center gap-[10px] text-[14px] text-[#4d5257]">
            {prefix}
            <span className="h-5 w-px bg-[#c6ccd2]" />
          </span>
        ) : null}
        <input
          {...input}
          className="min-w-0 flex-1 bg-transparent text-[14px] text-[#4d5257] outline-none placeholder:text-[#b9b9b9]"
        />
      </span>
      {error ? <span className="text-[12px] leading-[14px] text-[#d95959]">{error}</span> : null}
    </label>
  );
}

function PhoneField({ value, onChange, error }) {
  return (
    <Field
      label="手提電話"
      icon="phone"
      prefix="+852"
      error={error}
      type="tel"
      inputMode="numeric"
      autoComplete="tel-national"
      maxLength={8}
      placeholder="輸入手提電話號碼"
      value={value}
      onChange={(event) => onChange(phoneDigits(event.target.value))}
    />
  );
}

function EmailField({ value, onChange, error }) {
  return (
    <Field
      label="電郵"
      icon="email"
      error={error}
      type="email"
      inputMode="email"
      autoComplete="email"
      placeholder="輸入電郵地址"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function Button({ children, variant = "primary", loading = false, disabled, ...props }) {
  const look =
    variant === "primary"
      ? "bg-[#0091b2] text-white"
      : "border border-[#0091b2] bg-white text-[#0091b2]";
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-lg text-[16px] font-bold disabled:opacity-70 ${look}`}
    >
      {loading ? <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : null}
      {children}
    </button>
  );
}

function MethodToggle({ value, onChange }) {
  const options = [
    ["phone", "手提電話"],
    ["email", "電郵"],
  ];
  return (
    <div className="flex w-full gap-[10px]" role="tablist">
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={value === key}
          onClick={() => onChange(key)}
          className={`h-10 flex-1 rounded-[20px] text-[14px] ${
            value === key ? "bg-[#0091b2] font-bold text-white" : "border border-[#c6ccd2] bg-white text-[#797979]"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Hint({ children }) {
  return <p className="w-full text-center text-[12px] leading-[17px] text-[#797979]">{children}</p>;
}

function BottomLink({ question, action, onClick }) {
  return (
    <p className="mt-3 flex justify-center gap-1 text-[14px] leading-5">
      <span className="text-[#797979]">{question}</span>
      <button type="button" className="font-bold text-[#0091b2]" onClick={onClick}>
        {action}
      </button>
    </p>
  );
}

function Content({ children, onSubmit }) {
  return (
    <form
      noValidate
      className="mx-[15px] mt-6 flex flex-col gap-5 pb-8"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
    >
      {children}
    </form>
  );
}

/* ---------- Screens ---------- */

/** SI01 / SI01b (phone) · SI03 / SI03b (email) */
function SignIn({ method, setMethod, phone, setPhone, email, setEmail, onSent, goRegister }) {
  const { third_party_login_send_code } = useAuthenticate();
  const [error, setError] = useState("");
  const [busy, setBusy, busyLock] = useBusy();

  async function submit() {
    if (busyLock.current) return;
    if (method === "email") {
      const bad = emailError(email);
      setError(bad);
      if (bad) return;
      await loginWithEmail(email.trim());
      setError(COPY.emailSoon);
      return;
    }
    const bad = phoneError(phone);
    setError(bad);
    if (bad) return;
    const startedAt = Date.now();
    setBusy(true);
    const res = await third_party_login_send_code(thirdPartyLoginForm({ phone, usePrefix: false }));
    await ensureMinLoadingMs(startedAt);
    setBusy(false);
    if (!res?.status) {
      setError(res?.message || "發送驗證碼失敗，請稍後再試");
      return;
    }
    onSent();
  }

  return (
    <>
      <Header title="歡迎返嚟！" subtitle="登入後即可接單同管理你嘅訂單" />
      <Content onSubmit={submit}>
        <MethodToggle value={method} onChange={(next) => { setMethod(next); setError(""); }} />
        {method === "phone" ? (
          <PhoneField value={phone} error={error} onChange={(v) => { setPhone(v); setError(""); }} />
        ) : (
          <EmailField value={email} error={error} onChange={(v) => { setEmail(v); setError(""); }} />
        )}
        <Button type="submit" loading={busy}>{busy ? "發送中…" : "取得驗證碼"}</Button>
        <Hint>{method === "phone" ? "我哋會以 SMS 發送 6 位數驗證碼" : "我哋會發送 6 位數驗證碼到你嘅電郵"}</Hint>
        <BottomLink question="未有帳戶？" action="立即註冊" onClick={goRegister} />
      </Content>
      <FullPageLoadingGate active={busy} label="發送中…" />
    </>
  );
}

/** SU01 (empty) · SU02 (missing / wrong fields) */
function Register({ method, setMethod, phone, setPhone, email, setEmail, name, setName, onSent, goSignIn }) {
  const { third_party_login_send_code } = useAuthenticate();
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy, busyLock] = useBusy();
  const errorCount = Object.values(errors).filter(Boolean).length;

  function clear(key) {
    if (errors[key] || errors.form) setErrors((prev) => ({ ...prev, [key]: "", form: "" }));
  }

  async function submit() {
    if (busyLock.current) return;
    const next = {
      name: name.trim() ? "" : COPY.nameEmpty,
      contact: method === "phone" ? phoneError(phone) : emailError(email),
      agree: agree ? "" : COPY.agreeEmpty,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    if (method === "email") {
      await registerWithEmail({ name: name.trim(), email: email.trim() });
      setErrors({ form: COPY.emailSoon });
      return;
    }
    const startedAt = Date.now();
    setBusy(true);
    const res = await third_party_login_send_code(thirdPartyLoginForm({ phone, usePrefix: false }));
    await ensureMinLoadingMs(startedAt);
    setBusy(false);
    if (!res?.status) {
      setErrors({ form: res?.message || "發送驗證碼失敗，請稍後再試" });
      return;
    }
    onSent();
  }

  const banner = errors.form || (errorCount ? `仲有 ${errorCount} 項資料未填好，請檢查紅色欄位` : "");

  return (
    <>
      <Header title="成為 Lazy 專家" subtitle="建立帳戶後，再申請成為維修或寵物專家" />
      <Content onSubmit={submit}>
        {banner ? (
          <div role="alert" className="flex min-h-10 items-center gap-2 rounded-lg bg-[#fbeeee] px-3 py-[10px] text-[14px] leading-5 text-[#d95959]">
            <Icon name="alert" />
            <span>{banner}</span>
          </div>
        ) : null}
        <Field
          label="用戶名稱"
          icon="user"
          error={errors.name}
          autoComplete="name"
          placeholder="輸入用戶名稱"
          value={name}
          onChange={(event) => { setName(event.target.value); clear("name"); }}
        />
        <p className="-mb-0 text-[14px] font-bold leading-5 text-[#4d5257]">聯絡方式</p>
        <MethodToggle value={method} onChange={(next) => { setMethod(next); clear("contact"); }} />
        {method === "phone" ? (
          <PhoneField value={phone} error={errors.contact} onChange={(v) => { setPhone(v); clear("contact"); }} />
        ) : (
          <EmailField value={email} error={errors.contact} onChange={(v) => { setEmail(v); clear("contact"); }} />
        )}
        <div className="flex flex-col gap-[6px]">
          <label className="flex items-center gap-[10px] text-[14px] leading-5 text-[#797979]">
            <input type="checkbox" className="sr-only" checked={agree} onChange={(event) => { setAgree(event.target.checked); clear("agree"); }} />
            {agree ? (
              <span className="flex size-5 items-center justify-center rounded-full bg-[#0091b2] text-white">
                <Icon name="tick" />
              </span>
            ) : errors.agree ? (
              <span className="size-5 rounded-full border-[1.5px] border-[#d95959] bg-white" />
            ) : (
              <span className="size-5 rounded-full border-[1.5px] border-[#c6ccd2] bg-white" />
            )}
            {/* TODO: link 服務條款 / 私隱政策 when the pages exist */}
            <span>
              我同意 <span className="text-[#0091b2]">服務條款</span> 及 <span className="text-[#0091b2]">私隱政策</span>
            </span>
          </label>
          {errors.agree ? <span className="text-[12px] leading-[17px] text-[#d95959]">{errors.agree}</span> : null}
        </div>
        <Button type="submit" loading={busy}>{busy ? "發送中…" : "取得驗證碼"}</Button>
        <BottomLink question="已有帳戶？" action="登入" onClick={goSignIn} />
      </Content>
      <FullPageLoadingGate active={busy} label="發送中…" />
    </>
  );
}

/** SI02 (login) · SU03 (register) — same verify API as the old Verification page. */
function Otp({ phone, register, onBack, onVerified }) {
  const { third_party_login_send_code, third_party_login_verify_code } = useAuthenticate();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy, busyLock] = useBusy();
  const [busyLabel, setBusyLabel] = useState("驗證中…");
  const [focused, setFocused] = useState(true);
  const [timer, setTimer] = useState(RESEND_SECONDS);
  const inputRef = useRef(null);

  useEffect(() => {
    const id = window.setInterval(() => setTimer((t) => (t <= 0 ? 0 : t - 1)), 1000);
    return () => window.clearInterval(id);
  }, []);

  async function verify(entered = code) {
    if (busyLock.current) return;
    if (entered.length !== OTP_LENGTH) {
      setError(COPY.codeEmpty);
      inputRef.current?.focus();
      return;
    }
    const startedAt = Date.now();
    setBusyLabel("驗證中…");
    setBusy(true);
    setError("");
    const result = await third_party_login_verify_code(thirdPartyLoginForm({ phone, code: entered, usePrefix: false }));
    const session = result?.status ? await loadSession({ force: true }) : null;
    if (!result?.status || session?.authenticated !== true || !session?.next) {
      setBusy(false);
      setError(result?.message || "驗證碼不正確，請再試一次");
      setCode("");
      window.setTimeout(() => inputRef.current?.focus(), 0);
      return;
    }
    primeSessionCache(result?.message ? { ...session, authFlash: result.message } : session);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await ensureMinLoadingMs(startedAt);
    onVerified(session);
  }

  async function resend() {
    if (timer > 0 || busyLock.current) return;
    const startedAt = Date.now();
    setBusyLabel("發送中…");
    setBusy(true);
    const res = await third_party_login_send_code(thirdPartyLoginForm({ phone, usePrefix: false }));
    await ensureMinLoadingMs(startedAt);
    setBusy(false);
    if (!res?.status) {
      setError(res?.message || "發送驗證碼失敗，請稍後再試");
      return;
    }
    setError("");
    setCode("");
    setTimer(RESEND_SECONDS);
  }

  function onCode(value) {
    const digits = value.replace(/\D/g, "").slice(0, OTP_LENGTH);
    setCode(digits);
    if (error) setError("");
    if (digits.length === OTP_LENGTH) verify(digits);
  }

  return (
    <>
      <Header
        title={register ? "驗證手提電話" : "輸入驗證碼"}
        subtitle={`驗證碼已發送至 ${displayPhone(phone)}`}
        onBack={onBack}
      />
      <Content onSubmit={() => verify()}>
        <div className="relative flex justify-center gap-[9px]">
          {Array.from({ length: OTP_LENGTH }, (_, i) => {
            const active = focused && !busy && i === Math.min(code.length, OTP_LENGTH - 1);
            return (
              <span
                key={i}
                className={`flex h-[54px] w-[50px] items-center justify-center rounded-lg bg-white text-[20px] font-bold text-[#4d5257] ${
                  active ? "border-2 border-[#0091b2]" : error ? "border border-[#d95959]" : "border border-[#c6ccd2]"
                }`}
              >
                {code[i] ?? ""}
              </span>
            );
          })}
          <input
            ref={inputRef}
            autoFocus
            type="tel"
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="驗證碼"
            maxLength={OTP_LENGTH}
            value={code}
            disabled={busy}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(event) => onCode(event.target.value)}
            className="absolute inset-0 opacity-0"
          />
        </div>
        {error ? <p className="-mt-2 text-center text-[12px] leading-[17px] text-[#d95959]">{error}</p> : null}
        <p className="flex justify-center gap-1 text-[14px] leading-5">
          {timer > 0 ? (
            <>
              <span className="font-bold text-[#0091b2]">{mmss(timer)}</span>
              <span className="text-[#797979]">後可重新發送</span>
            </>
          ) : (
            <button type="button" className="font-bold text-[#0091b2]" disabled={busy} onClick={resend}>
              {busy && busyLabel === "發送中…" ? "發送中…" : "重新發送驗證碼"}
            </button>
          )}
        </p>
        <Button type="submit" loading={busy && busyLabel === "驗證中…"} disabled={busy}>{busy && busyLabel === "驗證中…" ? "驗證中…" : "確認"}</Button>
        <button type="button" onClick={onBack} className="text-center text-[14px] font-bold leading-5 text-[#0091b2]">
          更改手提電話號碼
        </button>
      </Content>
      <FullPageLoadingGate active={busy} label={busyLabel} />
    </>
  );
}

/** SU04 */
function RegisterDone({ name, next }) {
  return (
    <div className="mx-[15px] flex flex-col items-center gap-4 pt-[200px] pb-8 text-center">
      <span className="flex size-24 items-center justify-center rounded-full bg-[#e5f4f7] text-[#0091b2]">
        <Icon name="check" />
      </span>
      <h1 className="text-[22px] font-bold leading-8 text-[#4d5257]">註冊成功！</h1>
      <p className="text-[14px] leading-5 text-[#797979]">
        {name}，歡迎加入 Lazy！
        <br />
        下一步請申請成為專家，審批通過後就可以開始接單。
      </p>
      <span className="h-4" aria-hidden />
      <Button onClick={() => navigate("/apply/role", "replace")}>立即申請成為專家</Button>
      <Button variant="secondary" onClick={() => navigate(next || "/", "replace")}>
        稍後再說
      </Button>
    </div>
  );
}

/* ---------- Flow ---------- */

function NewLoginFlow() {
  const params = useSearchParams();
  const [view, setView] = useState(params.get("mode") === "register" ? "register" : "signin");
  const [method, setMethod] = useState("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [from, setFrom] = useState("signin");
  const [next, setNext] = useState("/");

  const shared = { method, setMethod, phone, setPhone, email, setEmail };

  if (view === "otp") {
    return (
      <Otp
        phone={phone}
        register={from === "register"}
        onBack={() => setView(from)}
        onVerified={(session) => {
          if (from === "register") {
            setNext(session.next);
            setView("done");
          } else {
            navigate(session.next, "replace");
          }
        }}
      />
    );
  }
  if (view === "done") return <RegisterDone name={name.trim()} next={next} />;
  if (view === "register") {
    return (
      <Register
        {...shared}
        name={name}
        setName={setName}
        goSignIn={() => setView("signin")}
        onSent={() => { setFrom("register"); setView("otp"); }}
      />
    );
  }
  return (
    <SignIn
      {...shared}
      goRegister={() => setView("register")}
      onSent={() => { setFrom("signin"); setView("otp"); }}
    />
  );
}

export default function NewLogin() {
  return (
    <div className="min-h-dvh bg-[#f9fafc] text-[#4d5257]">
      <NewLoginLoading />
      <Suspense fallback={null}>
        <NewLoginFlow />
      </Suspense>
    </div>
  );
}
