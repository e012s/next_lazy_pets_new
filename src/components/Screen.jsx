"use client";
import { iconSrc } from "@/icons/sources";
import { useRouter } from "next/navigation";
import { useSession } from "@/context/SessionContext";
import { navigate } from "@/library/navigation";

const DEFAULT_HEADER_CLASS = "h-[52px] gap-[6px] px-[15px]";
const DEFAULT_TITLE_CLASS =
  "min-w-0 flex-1 truncate text-[16px] leading-[23px] font-bold text-[#797979]";

export function Screen({
  title,
  backHref,
  hideBack = false,
  children,
  headerClassName,
  titleClassName,
  bottomNav = null,
  showMenu = false,
  onMenu,
  flat = false,
  subHeader = null,
  onBack,
}) {
  const router = useRouter();
  const session = useSession();
  const loggedIn = session?.authenticated === true;
  const registered = loggedIn && session.registered;

  function goBack() {
    if (onBack) onBack();
    else if (backHref) navigate(backHref, "replace");
    else router.back();
  }

  return (
    <div className="relative min-h-dvh bg-[#f9fafc] ">
      <header
        className={`sticky top-0 z-40 bg-white${flat ? " shadow-none" : " shadow-[0_3px_6px_rgba(16,40,48,0.16)]"}`}
      >
        <div className="safe-top-bar" aria-hidden />
        <div
          className={`flex items-center ${headerClassName ?? DEFAULT_HEADER_CLASS}`}
        >
          {hideBack ? null : (
            <button
              type="button"
              onClick={goBack}
              className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[#797979]"
              aria-label="返回"
            >
              <img
                src={iconSrc["back"]}
                alt=""
                aria-hidden
                className="inline-block size-4 object-contain"
              />
            </button>
          )}
          <h1
            className={titleClassName ?? DEFAULT_TITLE_CLASS}
          >
            {title}
          </h1>
          <div
            className={`flex shrink-0 items-center${showMenu ? " gap-[22px]" : " gap-0"}`}
          >
            <button
              type="button"
              onClick={() => navigate(loggedIn ? "/profile" : "/login")}
              className={`relative mr-1${showMenu ? " size-[30px]" : " size-8"}`}
              aria-label={loggedIn ? "我的專家檔案" : "登入"}
            >
              <img
                src={iconSrc["avatar"]}
                alt=""
                aria-hidden
                className={`inline-block object-contain${showMenu ? " size-[30px]" : " size-8"}`}
              />
              {registered ? null : (
                <span className="absolute -top-[3px] -right-[3px] size-2.5 rounded-full bg-[#d95959] ring-2 ring-white" />
              )}
            </button>
          </div>
        </div>
        {subHeader}
      </header>
      {children}
      {bottomNav ? (
        <div
          aria-hidden
          className="h-[calc(5rem+var(--safe-area-bottom))]"
        />
      ) : null}
      {bottomNav}
    </div>
  );
}
