import type { CookieIdentity, ParsedSetCookie, ParseSetCookieOptions } from "./types.js";
import { PRIORITY_VALUES, SAME_SITE_VALUES } from "./validate.js";

// RFC 6265 5.2.2 数字以外を含む Max-Age は属性ごと無視する
const MAX_AGE = /^-?\d+$/;

const isWhitespace = (ch: string) => ch === " " || ch === "\t" || ch === "\n" || ch === "\r";

/**
 * カンマで結合された複数の `Set-Cookie` を 1 本ずつに分割する
 *
 * `Expires=Thu, 01 Jan 1970 00:00:00 GMT` のようにカンマは日付にも現れるため、
 * 「カンマの後に `name=` の形が続く」場合だけを Cookie の区切りとみなす。
 * Node の `res.getHeader("Set-Cookie")` や `Headers.getSetCookie()` が使えない環境で、
 * `headers.get("set-cookie")` が返す結合済みの文字列を扱うときに使う。
 *
 * @example
 * splitSetCookieHeader("a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT, b=2; Path=/")
 * // => ["a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT", "b=2; Path=/"]
 */
export function splitSetCookieHeader(combined: string): string[] {
  const parts: string[] = [];
  const length = combined.length;
  let position = 0;

  const skipWhitespace = () => {
    while (position < length && isWhitespace(combined.charAt(position))) {
      position += 1;
    }
    return position < length;
  };

  while (position < length) {
    const start = position;
    let separatorFound = false;

    while (skipWhitespace()) {
      if (combined.charAt(position) !== ",") {
        position += 1;
        continue;
      }

      // カンマの後ろを先読みして "name=" の形かどうかを確かめる
      const commaPosition = position;
      position += 1;
      skipWhitespace();
      const candidateStart = position;
      while (position < length && !"=;,".includes(combined.charAt(position))) {
        position += 1;
      }

      if (position < length && combined.charAt(position) === "=") {
        separatorFound = true;
        parts.push(combined.slice(start, commaPosition));
        position = candidateStart;
        break;
      }

      // 日付などのカンマだったので読み進める
      position = commaPosition + 1;
    }

    if (!separatorFound) {
      parts.push(combined.slice(start));
      break;
    }
  }

  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

/**
 * `Set-Cookie` ヘッダー 1 本を構造体に変換する
 *
 * 属性名は大文字小文字を区別しない。解釈できない `Expires` / `Max-Age` / `SameSite` / `Priority` は無視する。
 * 値は既定ではデコードしない（{@link ParseSetCookieOptions.decode}）。
 *
 * @example
 * parseSetCookie("session=abc; Path=/; HttpOnly; SameSite=Lax")
 * // => { name: "session", value: "abc", path: "/", httpOnly: true, secure: false, partitioned: false, sameSite: "lax" }
 */
export function parseSetCookie(header: string, options: ParseSetCookieOptions = {}): ParsedSetCookie {
  const [pair = "", ...attributes] = header.split(";");
  const separator = pair.indexOf("=");
  const name = separator === -1 ? "" : pair.slice(0, separator).trim();
  const rawValue = separator === -1 ? pair.trim() : pair.slice(separator + 1).trim();
  const value = options.decode ? options.decode(rawValue) : rawValue;

  const cookie: ParsedSetCookie = { name, value, secure: false, httpOnly: false, partitioned: false };

  for (const attribute of attributes) {
    const eq = attribute.indexOf("=");
    const key = (eq === -1 ? attribute : attribute.slice(0, eq)).trim().toLowerCase();
    const attributeValue = eq === -1 ? "" : attribute.slice(eq + 1).trim();

    switch (key) {
      case "domain":
        if (attributeValue !== "") cookie.domain = attributeValue;
        break;
      case "path":
        if (attributeValue !== "") cookie.path = attributeValue;
        break;
      case "expires": {
        const date = new Date(attributeValue);
        if (!Number.isNaN(date.getTime())) cookie.expires = date;
        break;
      }
      case "max-age":
        if (MAX_AGE.test(attributeValue)) cookie.maxAge = Number(attributeValue);
        break;
      case "secure":
        cookie.secure = true;
        break;
      case "httponly":
        cookie.httpOnly = true;
        break;
      case "partitioned":
        cookie.partitioned = true;
        break;
      case "samesite": {
        const sameSite = attributeValue.toLowerCase();
        if (SAME_SITE_VALUES.has(sameSite)) cookie.sameSite = sameSite as NonNullable<ParsedSetCookie["sameSite"]>;
        break;
      }
      case "priority": {
        const priority = attributeValue.toLowerCase();
        if (PRIORITY_VALUES.has(priority)) cookie.priority = priority as NonNullable<ParsedSetCookie["priority"]>;
        break;
      }
      default:
        // 未知の属性は無視する
        break;
    }
  }

  return cookie;
}

/**
 * 複数の `Set-Cookie` を構造体の配列に変換する
 *
 * 文字列（カンマ結合済みでもよい）、文字列の配列、`null` / `undefined` を受け付ける。
 * カンマで分割するのは文字列を渡したときだけ。配列は `Headers.getSetCookie()` のように 1 要素が 1 本とみなし、
 * 値にカンマを含む Cookie を壊さないよう分割しない。
 */
export function parseSetCookies(
  headers: string | readonly string[] | null | undefined,
  options: ParseSetCookieOptions = {}
): ParsedSetCookie[] {
  if (headers == null) {
    return [];
  }
  const list = typeof headers === "string" ? splitSetCookieHeader(headers) : headers;
  return list.map((header) => parseSetCookie(header, options));
}

/**
 * 2 つの Cookie が同じものを指すかを判定する
 *
 * ブラウザは名前・Domain・Path が一致する Cookie を同一とみなして上書きするので、同じ規則で比較する。
 * Domain は大文字小文字を区別せず、先頭のドットも無視する。
 * `Partitioned`（CHIPS）の有無が違う Cookie は別々に保存されるため、別物とみなす。
 */
export function isSameCookie(a: CookieIdentity, b: CookieIdentity): boolean {
  const normalizeDomain = (domain: string | undefined) => (domain ?? "").replace(/^\./, "").toLowerCase();
  return (
    a.name === b.name &&
    normalizeDomain(a.domain) === normalizeDomain(b.domain) &&
    (a.path ?? "") === (b.path ?? "") &&
    (a.partitioned ?? false) === (b.partitioned ?? false)
  );
}
