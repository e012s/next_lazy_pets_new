import Login from "@/pages/auth/Login";
import NewLogin from "@/pages/auth/NewLogin";
import appConfig from "../../../../appconfig.json";

export const metadata = { title: "登入" };

function useNewLoginScreen() {
  if (appConfig.useNewLogin) return true;
  return String(appConfig.loginMethod ?? "").trim() === "email";
}

export default function Page() {
  return useNewLoginScreen() ? <NewLogin /> : <Login />;
}
