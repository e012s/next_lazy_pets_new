import Login from "@/pages/auth/Login";
import NewLogin from "@/pages/auth/NewLogin";
import appConfig from "../../../../appconfig.json";
export const metadata = { title: "登入" };
export default function Page() {
    return appConfig.useNewLogin ? <NewLogin /> : <Login />;
}
