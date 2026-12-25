import * as browser from "../browser/index.js";
import type { CookieOptions, CookieRecord, DeletionOptions, ParseOptions } from "../core/index.js";
import { parse } from "../core/index.js";
import type { NodeRequestLike, NodeResponseLike, NodeWriteOptions } from "../node/index.js";
import * as node from "../node/index.js";
import type { HeadersSource } from "../web/index.js";
import * as web from "../web/index.js";

/**
 * サーバー側の文脈。`getServerSideProps` の `ctx`、Express の `{ req, res }`、
 * fetch 系フレームワークの `{ req: Request, res: Response }` などをそのまま渡せる
 */
export interface CookieContext {
  req?: NodeRequestLike | HeadersSource | undefined;
  res?: NodeResponseLike | HeadersSource | undefined;
}

/**
 * {@link getCookies} などに渡せる文脈
 *
 * - `{ req, res }` 形式のオブジェクト（Koa の `ctx` もこの形を満たす）
 * - Node の `IncomingMessage`、Web の `Request` / `Headers` そのもの（読み取り専用）
 * - `null` / `undefined`（ブラウザなら `document.cookie` を使う）
 */
export type CookieContextInput = CookieContext | NodeRequestLike | HeadersSource | null | undefined;

function isWebHeaders(value: unknown): value is Headers {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { get?: unknown }).get === "function" &&
    typeof (value as { append?: unknown }).append === "function"
  );
}

function isHeadersSource(value: unknown): value is HeadersSource {
  return (
    isWebHeaders(value) ||
    (typeof value === "object" && value !== null && isWebHeaders((value as { headers?: unknown }).headers))
  );
}

function isNodeRequest(value: unknown): value is NodeRequestLike {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { headers?: unknown }).headers === "object" &&
    (value as { headers: unknown }).headers !== null &&
    !isWebHeaders((value as { headers: unknown }).headers)
  );
}

function isNodeResponse(value: unknown): value is NodeResponseLike {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { getHeader?: unknown }).getHeader === "function" &&
    typeof (value as { setHeader?: unknown }).setHeader === "function"
  );
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

/** `ctx` が `{ req, res }` ではなく、リクエストそのもの（または `Headers`）か */
function isRequestItself(ctx: NonNullable<CookieContextInput>): ctx is NodeRequestLike | HeadersSource {
  // Koa の ctx は req / res に加えて headers・get・append も持つので、req があれば必ず文脈として扱う
  return (ctx as CookieContext).req == null && (isHeadersSource(ctx) || isNodeRequest(ctx));
}

/**
 * 渡された文脈からリクエストとレスポンスを取り出す
 *
 * どちらも渡されていなければ `undefined` を返す。このときだけ `document.cookie` を使う。
 * サーバーに jsdom などのグローバルな `document` があるとき、それを介して Cookie が別のリクエストへ漏れるのを防ぐため。
 */
function resolveContext(ctx: CookieContextInput): { request: unknown; response: unknown } | undefined {
  if (ctx == null) {
    return undefined;
  }
  if (isRequestItself(ctx)) {
    return { request: ctx, response: undefined };
  }
  const { req, res } = ctx;
  return req == null && res == null ? undefined : { request: req, response: res };
}

/**
 * 文脈に応じて Cookie を読み取る
 *
 * 1. `ctx.req` または `ctx` 自体から `Cookie` ヘッダーを読む（Node の `IncomingMessage` と Web の `Request` / `Headers` に対応）
 * 2. リクエストもレスポンスも渡されておらず、ブラウザで動いていれば `document.cookie` を読む
 * 3. どちらも無ければ空オブジェクト
 *
 * リクエストが渡されていれば、Cookie が無くても `document.cookie` は読まない。
 */
export function getCookies(ctx?: CookieContextInput, options?: ParseOptions): CookieRecord {
  const resolved = resolveContext(ctx);
  if (!resolved) {
    // document が無い環境では空オブジェクトになる
    return browser.getCookies(options);
  }
  const { request } = resolved;
  if (isHeadersSource(request)) {
    return web.getCookies(request, options);
  }
  return isNodeRequest(request) ? node.getCookies(request, options) : parse(undefined, options);
}

/** 名前を指定して Cookie を 1 件取得する。`ctx` の扱いは {@link getCookies} と同じ */
export function getCookie(ctx: CookieContextInput, name: string, options?: ParseOptions): string | undefined {
  return getCookies(ctx, options)[name];
}

/**
 * 文脈に応じて Cookie を書き込む
 *
 * - `ctx.res` が Node の `ServerResponse` なら `Set-Cookie` ヘッダーに追記する
 * - `ctx.res` が Web の `Response` / `Headers` なら `Set-Cookie` を追記する
 * - リクエストもレスポンスも渡されておらず、ブラウザで動いていれば `document.cookie` に書く
 *
 * 書き込み先が無い場合や、ヘッダー送信済みで書き込めなかった場合は `false` を返す
 */
export function setCookie(
  ctx: CookieContextInput,
  name: string,
  value: string,
  options: CookieOptions & NodeWriteOptions = {}
): boolean {
  const { onHeadersSent: _ignored, ...cookieOptions } = options;
  const resolved = resolveContext(ctx);
  if (!resolved) {
    if (!isBrowser()) {
      return false;
    }
    browser.setCookie(name, value, cookieOptions);
    return true;
  }
  const { response } = resolved;
  if (isNodeResponse(response)) {
    node.setCookie(response, name, value, options);
    // 送信済みで onHeadersSent が "warn" / "ignore" なら書き込まれていない
    return !response.headersSent;
  }
  if (isHeadersSource(response)) {
    web.setCookie(response, name, value, cookieOptions);
    return true;
  }
  return false;
}

/**
 * 文脈に応じて Cookie を削除する。振り分けは {@link setCookie} と同じ
 */
export function deleteCookie(
  ctx: CookieContextInput,
  name: string,
  options: DeletionOptions & NodeWriteOptions = {}
): boolean {
  const { onHeadersSent: _ignored, ...cookieOptions } = options;
  const resolved = resolveContext(ctx);
  if (!resolved) {
    if (!isBrowser()) {
      return false;
    }
    browser.deleteCookie(name, cookieOptions);
    return true;
  }
  const { response } = resolved;
  if (isNodeResponse(response)) {
    node.deleteCookie(response, name, options);
    return !response.headersSent;
  }
  if (isHeadersSource(response)) {
    web.deleteCookie(response, name, cookieOptions);
    return true;
  }
  return false;
}
