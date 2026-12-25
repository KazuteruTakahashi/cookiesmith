// SSR とブラウザの両方から呼ばれるコードで使う例（Next.js Pages Router の getServerSideProps を想定）
//
// `cookiesmith/universal` は渡された ctx を見て振り分ける:
//   - ctx.req が Node の IncomingMessage なら req.headers.cookie を読む
//   - ctx.res が Node の ServerResponse なら Set-Cookie ヘッダーに書く
//   - ctx が無くブラウザで動いていれば document.cookie を使う
import { deleteCookie, getCookie } from "cookiesmith/universal";
import type { IncomingMessage, ServerResponse } from "node:http";

interface ServerSideContext {
  req: IncomingMessage;
  res: ServerResponse;
}

const SESSION_COOKIE = "session";

/** SSR とブラウザのどちらからでも呼べる */
export const isLoggedIn = (ctx?: ServerSideContext): boolean => getCookie(ctx, SESSION_COOKIE) !== undefined;

/** SSR ならレスポンスヘッダー、ブラウザなら document.cookie から削除する */
export const clearSession = (ctx?: ServerSideContext): void => {
  deleteCookie(ctx, SESSION_COOKIE, { path: "/" });
};

// getServerSideProps の例
export const getServerSideProps = (ctx: ServerSideContext) => {
  if (!isLoggedIn(ctx)) {
    clearSession(ctx); // 壊れたセッション Cookie を消してからログイン画面へ
    return { redirect: { destination: "/login", permanent: false } };
  }
  return { props: {} };
};
