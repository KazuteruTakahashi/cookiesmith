// Node.js の素の http サーバーで使う例
import { deleteCookie, getCookie, setCookie } from "cookiesmith/node";
import { createServer } from "node:http";

createServer((req, res) => {
  const session = getCookie(req, "session");

  if (req.url === "/login") {
    setCookie(res, "session", crypto.randomUUID(), {
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24,
    });
    res.end("logged in");
    return;
  }

  if (req.url === "/logout") {
    // 発行時と同じ path を渡す
    deleteCookie(res, "session", { path: "/" });
    res.end("logged out");
    return;
  }

  res.end(session ? `hello ${session}` : "hello guest");
}).listen(3000);
