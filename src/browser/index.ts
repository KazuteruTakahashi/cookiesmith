import type { CookieOptions, CookieRecord, DeletionOptions, ParseOptions } from "../core/index.js";
import { parse, serialize, serializeDeletion } from "../core/index.js";

function requireDocument(): Document {
  if (typeof document === "undefined") {
    throw new Error("cookiesmith/browser cannot write cookies because document is not available");
  }
  return document;
}

/**
 * `document.cookie` を解析する。`document` が無い環境では空オブジェクトを返す
 */
export function getCookies(options?: ParseOptions): CookieRecord {
  return parse(typeof document === "undefined" ? undefined : document.cookie, options);
}

/** 名前を指定して Cookie を 1 件取得する */
export function getCookie(name: string, options?: ParseOptions): string | undefined {
  return getCookies(options)[name];
}

/**
 * `document.cookie` に Cookie を書き込む
 *
 * ブラウザは `HttpOnly` 付きの代入を無視するため、`httpOnly: true` は例外にする。
 *
 * @throws {TypeError} 名前・値・属性が不正なとき、または `httpOnly` が指定されたとき
 * @throws {Error} `document` が無い環境で呼んだとき
 */
export function setCookie(name: string, value: string, options: CookieOptions = {}): void {
  if (options.httpOnly) {
    throw new TypeError("HttpOnly cookies cannot be set from the browser");
  }
  requireDocument().cookie = serialize(name, value, options);
}

/**
 * `document.cookie` から Cookie を削除する
 *
 * 発行時と同じ `domain` / `path` を渡す必要がある
 */
export function deleteCookie(name: string, options: DeletionOptions = {}): void {
  if (options.httpOnly) {
    throw new TypeError("HttpOnly cookies cannot be deleted from the browser");
  }
  requireDocument().cookie = serializeDeletion(name, options);
}

/** ブラウザが Cookie を受け付ける設定かどうか。`navigator` が無い環境では `false` */
export function areCookiesEnabled(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  // Node 22 のグローバル navigator には cookieEnabled が無いので、型定義より広く扱う
  const { cookieEnabled } = navigator as { cookieEnabled?: boolean | undefined };
  return cookieEnabled === true;
}

/** 非同期の `CookieStore` API が使えるかどうか */
export function isCookieStoreSupported(): boolean {
  return "cookieStore" in globalThis;
}
