import type {
  CookieOptions,
  CookieRecord,
  DeletionOptions,
  ParsedSetCookie,
  ParseOptions,
  ParseSetCookieOptions,
} from "../core/index.js";
import {
  isSameCookie,
  parse,
  parseSetCookie,
  serialize,
  serializeDeletion,
  splitSetCookieHeader,
} from "../core/index.js";

/**
 * `Headers` そのもの、または `headers` プロパティに `Headers` を持つもの（`Request` / `Response` など）
 */
export type HeadersSource = Headers | { headers: Headers };

function toHeaders(source: HeadersSource): Headers {
  return "headers" in source ? source.headers : source;
}

/** `Headers.getSetCookie()` は 1 本ずつ返すのでそのまま使い、無い環境でだけ結合済みの文字列を分割する */
function readSetCookieStrings(headers: Headers): string[] {
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }
  return splitSetCookieHeader(headers.get("set-cookie") ?? "");
}

/** 同じ Cookie の Set-Cookie を置き換えて追記する */
function appendReplacing(headers: Headers, serialized: string): void {
  const incoming = parseSetCookie(serialized);
  const kept = readSetCookieStrings(headers).filter((raw) => !isSameCookie(parseSetCookie(raw), incoming));
  headers.delete("set-cookie");
  for (const raw of kept) {
    headers.append("set-cookie", raw);
  }
  headers.append("set-cookie", serialized);
}

/**
 * `Cookie` リクエストヘッダーを解析する
 *
 * @param source `Request` や `Headers`
 * @example
 * export default { fetch(request) { const { session } = getCookies(request); } }
 */
export function getCookies(source: HeadersSource, options?: ParseOptions): CookieRecord {
  return parse(toHeaders(source).get("cookie"), options);
}

/** 名前を指定して Cookie を 1 件取得する */
export function getCookie(source: HeadersSource, name: string, options?: ParseOptions): string | undefined {
  return getCookies(source, options)[name];
}

/**
 * `Set-Cookie` レスポンスヘッダーを解析する
 *
 * `Headers.getSetCookie()` があればそれを使い、無ければ `get("set-cookie")` の結合文字列を分割する。
 * ブラウザの `fetch` が返す `Response` では `Set-Cookie` はブラウザ側で取り除かれているため空になる。
 */
export function getSetCookies(source: HeadersSource, options?: ParseSetCookieOptions): ParsedSetCookie[] {
  return readSetCookieStrings(toHeaders(source)).map((header) => parseSetCookie(header, options));
}

/**
 * `Set-Cookie` を追記する
 *
 * 同じ Cookie（{@link isSameCookie}）の Set-Cookie が既にあれば置き換える（後勝ち）。
 * `fetch` の戻り値など immutable な `Headers` に対しては例外になる。
 *
 * @throws {TypeError} 名前・値・属性が不正なとき、または `Headers` が変更不可のとき
 */
export function setCookie(target: HeadersSource, name: string, value: string, options: CookieOptions = {}): void {
  appendReplacing(toHeaders(target), serialize(name, value, options));
}

/**
 * Cookie を削除する `Set-Cookie` を追記する
 *
 * 発行時と同じ `domain` / `path` を渡す必要がある
 */
export function deleteCookie(target: HeadersSource, name: string, options: DeletionOptions = {}): void {
  appendReplacing(toHeaders(target), serializeDeletion(name, options));
}
