import type {
  CookieOptions,
  CookieRecord,
  DeletionOptions,
  ParsedSetCookie,
  ParseOptions,
  ParseSetCookieOptions,
} from "../core/index.js";
import { isSameCookie, parse, parseSetCookie, serialize, serializeDeletion } from "../core/index.js";

/**
 * `http.IncomingMessage` のうち Cookie の読み取りに必要な部分
 *
 * `getServerSideProps` の `ctx.req` や Express の `req` もこの形を満たす
 */
export interface NodeRequestLike {
  headers: { cookie?: string | string[] | undefined };
}

/**
 * `http.ServerResponse` のうち `Set-Cookie` の書き込みに必要な部分
 */
export interface NodeResponseLike {
  readonly headersSent: boolean;
  getHeader(name: string): number | string | string[] | undefined;
  setHeader(name: string, value: string | string[]): unknown;
}

/** ヘッダー送信済みのときの振る舞い */
export type HeadersSentPolicy = "throw" | "warn" | "ignore";

/** Node 向け書き込みオプション */
export interface NodeWriteOptions {
  /** ヘッダー送信済みのときの振る舞い。既定は `"throw"` */
  onHeadersSent?: HeadersSentPolicy | undefined;
}

function readCookieHeader(req: NodeRequestLike): string | undefined {
  const { cookie } = req.headers;
  return Array.isArray(cookie) ? cookie.join("; ") : cookie;
}

/** Node では文字列 1 つ・配列の 1 要素がそれぞれ 1 本の `Set-Cookie` なので、値のカンマで分割しない */
function readSetCookieStrings(res: NodeResponseLike): string[] {
  const current = res.getHeader("set-cookie");
  if (current === undefined || typeof current === "number") {
    return [];
  }
  return typeof current === "string" ? [current] : current;
}

function writeSetCookie(res: NodeResponseLike, serialized: string, policy: HeadersSentPolicy): void {
  const incoming = parseSetCookie(serialized);
  if (res.headersSent) {
    // セッション ID などがログに残らないよう、値は含めず名前だけを示す
    const message = `Cannot write cookie "${incoming.name}": response headers have already been sent`;
    if (policy === "throw") {
      throw new Error(message);
    }
    if (policy === "warn") {
      console.warn(message);
    }
    return;
  }
  const kept = readSetCookieStrings(res).filter((raw) => !isSameCookie(parseSetCookie(raw), incoming));
  res.setHeader("Set-Cookie", [...kept, serialized]);
}

/**
 * リクエストの `Cookie` ヘッダーを解析する
 *
 * @example
 * http.createServer((req, res) => { const { session } = getCookies(req); });
 */
export function getCookies(req: NodeRequestLike, options?: ParseOptions): CookieRecord {
  return parse(readCookieHeader(req), options);
}

/** 名前を指定して Cookie を 1 件取得する */
export function getCookie(req: NodeRequestLike, name: string, options?: ParseOptions): string | undefined {
  return getCookies(req, options)[name];
}

/** レスポンスに設定済みの `Set-Cookie` を解析する */
export function getSetCookies(res: NodeResponseLike, options?: ParseSetCookieOptions): ParsedSetCookie[] {
  return readSetCookieStrings(res).map((header) => parseSetCookie(header, options));
}

/**
 * レスポンスに `Set-Cookie` を追記する
 *
 * 同じ Cookie（{@link isSameCookie}）の Set-Cookie が既にあれば置き換える（後勝ち）。
 * ヘッダー送信済みのときは既定で例外になる（{@link NodeWriteOptions.onHeadersSent}）。
 *
 * @throws {TypeError} 名前・値・属性が不正なとき
 * @throws {Error} ヘッダー送信済みで `onHeadersSent` が `"throw"` のとき
 */
export function setCookie(
  res: NodeResponseLike,
  name: string,
  value: string,
  options: CookieOptions & NodeWriteOptions = {}
): void {
  const { onHeadersSent = "throw", ...cookieOptions } = options;
  writeSetCookie(res, serialize(name, value, cookieOptions), onHeadersSent);
}

/**
 * Cookie を削除する `Set-Cookie` を追記する
 *
 * 発行時と同じ `domain` / `path` を渡す必要がある
 */
export function deleteCookie(
  res: NodeResponseLike,
  name: string,
  options: DeletionOptions & NodeWriteOptions = {}
): void {
  const { onHeadersSent = "throw", ...cookieOptions } = options;
  writeSetCookie(res, serializeDeletion(name, cookieOptions), onHeadersSent);
}
