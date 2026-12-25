import type { CookieOptions, DeletionOptions } from "./types.js";
import { assertCookieName, assertCookieOptions, assertCookieSize, assertCookieValue } from "./validate.js";

/** 先頭だけ大文字にする（`lax` → `Lax`） */
function capitalize(value: string): string {
  const lower = value.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** 不正なサロゲートなどで `encodeURIComponent` が投げる `URIError` を `TypeError` に揃える */
function encodeValue(name: string, value: string, encode: (value: string) => string): string {
  try {
    return encode(value);
  } catch (error) {
    if (error instanceof URIError) {
      throw new TypeError(`Failed to encode the value of cookie ${JSON.stringify(name)}`, { cause: error });
    }
    throw error;
  }
}

/**
 * `Set-Cookie` ヘッダーの値を組み立てる
 *
 * 値は {@link CookieOptions.encode}（既定は `encodeURIComponent`）でエンコードし、
 * 名前・値・属性を RFC 6265 に沿って検証してから連結する。
 * 属性の出力順は Max-Age, Domain, Path, Expires, HttpOnly, Secure, Partitioned, Priority, SameSite。
 *
 * @throws {TypeError} 名前・値・属性が不正なとき、または値をエンコードできないとき（{@link assertCookieOptions} を参照）
 * @example
 * serialize("session", "abc 123", { path: "/", httpOnly: true, secure: true, sameSite: "lax" })
 * // => "session=abc%20123; Path=/; HttpOnly; Secure; SameSite=Lax"
 */
export function serialize(name: string, value: string, options: CookieOptions = {}): string {
  assertCookieName(name);
  const encoded = encodeValue(name, value, options.encode ?? encodeURIComponent);
  assertCookieValue(encoded);
  assertCookieSize(name, encoded);
  assertCookieOptions(name, options);

  const parts = [`${name}=${encoded}`];

  if (options.maxAge !== undefined) {
    parts.push(`Max-Age=${String(options.maxAge)}`);
  }
  if (options.domain !== undefined && options.domain !== "") {
    parts.push(`Domain=${options.domain}`);
  }
  if (options.path !== undefined && options.path !== "") {
    parts.push(`Path=${options.path}`);
  }
  if (options.expires !== undefined) {
    parts.push(`Expires=${options.expires.toUTCString()}`);
  }
  if (options.httpOnly) {
    parts.push("HttpOnly");
  }
  if (options.secure) {
    parts.push("Secure");
  }
  if (options.partitioned) {
    parts.push("Partitioned");
  }
  if (options.priority !== undefined) {
    parts.push(`Priority=${capitalize(options.priority)}`);
  }
  if (options.sameSite !== undefined) {
    parts.push(`SameSite=${capitalize(options.sameSite)}`);
  }

  return parts.join("; ");
}

/**
 * Cookie を削除するための `Set-Cookie` ヘッダーの値を組み立てる
 *
 * 値を空にし、`Max-Age=0` と `Expires=Thu, 01 Jan 1970 00:00:00 GMT` を付ける。
 * ブラウザは名前・Domain・Path の組で Cookie を同一視するため、発行時と同じ `domain` / `path` を渡す必要がある。
 *
 * @example
 * serializeDeletion("session", { path: "/" })
 * // => "session=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"
 */
export function serializeDeletion(name: string, options: DeletionOptions = {}): string {
  return serialize(name, "", { ...options, maxAge: 0, expires: new Date(0) });
}
