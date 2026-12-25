// Web 標準の Request / Response を使う環境（Cloudflare Workers、Deno、Bun、Hono など）で使う例
import { getCookies, setCookie } from "cookiesmith/web";

export default {
  fetch(request: Request): Response {
    const { theme = "light" } = getCookies(request);

    const response = new Response(`theme: ${theme}`, {
      headers: { "content-type": "text/plain" },
    });

    // Response の headers に Set-Cookie を追記する。同じ名前・Path があれば置き換わる
    setCookie(response, "theme", theme === "light" ? "dark" : "light", {
      path: "/",
      secure: true,
      sameSite: "lax",
    });

    return response;
  },
};
