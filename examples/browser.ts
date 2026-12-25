// ブラウザで document.cookie を扱う例
import { areCookiesEnabled, deleteCookie, getCookie, setCookie } from "cookiesmith/browser";

if (!areCookiesEnabled()) {
  console.warn("Cookie が無効になっています");
}

// HttpOnly はブラウザからは設定できないので TypeError になる
setCookie("theme", "dark", { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });

console.log(getCookie("theme")); // "dark"

// 発行時と同じ path を渡す
deleteCookie("theme", { path: "/" });
