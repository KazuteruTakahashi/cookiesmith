import type { CookieOptions } from "./types.js";

// RFC 6265 4.1.1 cookie-name = token (RFC 2616 2.2)
// token は CTL・区切り文字 ( ) < > @ , ; : \ " / [ ] ? = { } SP HT を含まない 1 文字以上の ASCII
const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

// RFC 6265 4.1.1 cookie-octet = %x21 / %x23-2B / %x2D-3A / %x3C-5B / %x5D-7E
// CTL・空白・二重引用符・カンマ・セミコロン・バックスラッシュを含まない
const COOKIE_OCTETS = /^[\u0021\u0023-\u002B\u002D-\u003A\u003C-\u005B\u005D-\u007E]*$/;

// Domain / Path などの属性値。印字可能な ASCII のうちセミコロンを除いたもの
const ATTRIBUTE_VALUE = /^[\u0020-\u003A\u003C-\u007E]*$/;

// RFC 6265bis 5.7 ブラウザは名前と値の合計がこれを超える Cookie を無視する
const MAX_NAME_VALUE_BYTES = 4096;

// ホスト名の 1 ラベル。実在するホスト名に合わせてアンダースコアも許す
const DOMAIN_LABEL = /^[0-9A-Za-z_-]{1,63}$/;

/** `SameSite` に指定できる値（小文字） */
export const SAME_SITE_VALUES: ReadonlySet<string> = new Set(["lax", "strict", "none"]);

/** `Priority` に指定できる値（小文字） */
export const PRIORITY_VALUES: ReadonlySet<string> = new Set(["low", "medium", "high"]);

const describe = (value: unknown) => JSON.stringify(value);

/** 型を経由しない呼び出し（JS や外部設定の値）でも属性を注入されないよう、列挙値を実行時にも検証する */
function assertEnumValue(label: string, value: unknown, allowed: ReadonlySet<string>): void {
  if (typeof value !== "string" || !allowed.has(value.toLowerCase())) {
    throw new TypeError(`${label} must be one of ${[...allowed].join(", ")}: received ${describe(value)}`);
  }
}

/**
 * Cookie 名が RFC 6265 の token であることを検証する
 * @throws {TypeError} 使用できない文字を含む、または空のとき
 */
export function assertCookieName(name: string): void {
  if (!TOKEN.test(name)) {
    throw new TypeError(
      `Invalid cookie name ${describe(name)}: must be a non-empty RFC 6265 token (no whitespace, control characters, or separators)`
    );
  }
}

/**
 * エンコード済みの Cookie 値が cookie-octet の範囲内であることを検証する
 *
 * セッション ID などがログに残らないよう、例外のメッセージに値は含めない
 * @throws {TypeError} 使用できない文字を含むとき
 */
export function assertCookieValue(value: string): void {
  if (!COOKIE_OCTETS.test(value)) {
    throw new TypeError(
      "Invalid cookie value: must not contain whitespace, double quotes, commas, semicolons, backslashes, control characters, or non-ASCII characters"
    );
  }
}

/**
 * Domain / Path などの属性値に制御文字やセミコロンが含まれないことを検証する
 * @throws {TypeError} 使用できない文字を含むとき
 */
export function assertCookieAttribute(label: string, value: string): void {
  if (!ATTRIBUTE_VALUE.test(value)) {
    throw new TypeError(
      `Invalid ${label} ${describe(value)}: must contain only printable ASCII characters except semicolons`
    );
  }
}

/**
 * 名前とエンコード済みの値の合計が、ブラウザの受け付ける大きさに収まることを検証する
 *
 * どちらも検証済みで ASCII だけなので、文字数とバイト数は一致する
 * @throws {TypeError} 合計が 4096 バイトを超えるとき
 */
export function assertCookieSize(name: string, encodedValue: string): void {
  const size = name.length + encodedValue.length;
  if (size > MAX_NAME_VALUE_BYTES) {
    throw new TypeError(
      `Cookie is too large: name and encoded value must not exceed ${String(MAX_NAME_VALUE_BYTES)} bytes (received ${String(size)})`
    );
  }
}

/** Domain がホスト名の形（先頭のドットは可）であることを検証する。URL やポート番号は受け付けない */
function assertCookieDomain(domain: string): void {
  const labels = domain.replace(/^\./, "").split(".");
  if (!labels.every((label) => DOMAIN_LABEL.test(label) && !label.startsWith("-") && !label.endsWith("-"))) {
    throw new TypeError(`Invalid Domain ${describe(domain)}: must be a host name without a scheme, port, or path`);
  }
}

/**
 * `Set-Cookie` を組み立てる前に属性の組み合わせを検証する
 *
 * - `domain` はホスト名、`path` は `/` で始まり {@link assertCookieAttribute} を満たす（空文字は未指定とみなす）
 * - `expires` は有効な Date、`maxAge` は安全な整数
 * - `sameSite` / `priority` は定義済みの値のいずれか（大文字小文字は区別しない）
 * - `sameSite: "none"` と `partitioned` は `secure` が必須
 * - `__Secure-` プレフィックスは `secure` が必須
 * - `__Host-` プレフィックスは `secure` かつ `path: "/"` かつ `domain` 無しが必須
 * - プレフィックスはブラウザと同じく大文字小文字を区別せずに判定する
 *
 * @throws {TypeError} いずれかの規則に反するとき
 */
export function assertCookieOptions(name: string, options: CookieOptions): void {
  if (options.domain !== undefined && options.domain !== "") {
    assertCookieDomain(options.domain);
  }
  if (options.path !== undefined && options.path !== "") {
    assertCookieAttribute("Path", options.path);
    if (!options.path.startsWith("/")) {
      throw new TypeError(`Invalid Path ${describe(options.path)}: must start with "/", otherwise browsers ignore it`);
    }
  }
  if (options.expires !== undefined && Number.isNaN(options.expires.getTime())) {
    throw new TypeError("expires must be a valid Date");
  }
  if (options.maxAge !== undefined && !Number.isSafeInteger(options.maxAge)) {
    throw new TypeError(`maxAge must be a safe integer in seconds: received ${String(options.maxAge)}`);
  }
  if (options.sameSite !== undefined) {
    assertEnumValue("sameSite", options.sameSite, SAME_SITE_VALUES);
  }
  if (options.priority !== undefined) {
    assertEnumValue("priority", options.priority, PRIORITY_VALUES);
  }
  if (options.sameSite?.toLowerCase() === "none" && !options.secure) {
    throw new TypeError("SameSite=None cookies require secure: true");
  }
  if (options.partitioned && !options.secure) {
    throw new TypeError("Partitioned cookies require secure: true");
  }
  const lowerName = name.toLowerCase();
  if (lowerName.startsWith("__secure-") && !options.secure) {
    throw new TypeError("Cookies with the __Secure- prefix require secure: true");
  }
  if (lowerName.startsWith("__host-")) {
    if (!options.secure) {
      throw new TypeError("Cookies with the __Host- prefix require secure: true");
    }
    if (options.path !== "/") {
      throw new TypeError('Cookies with the __Host- prefix require path: "/"');
    }
    if (options.domain !== undefined) {
      throw new TypeError("Cookies with the __Host- prefix must not set domain");
    }
  }
}
