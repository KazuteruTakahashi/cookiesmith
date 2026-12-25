/** `SameSite` 属性の値。大文字小文字はどちらでも受け付け、出力時に先頭大文字へ正規化する */
export type SameSite = "lax" | "strict" | "none" | "Lax" | "Strict" | "None";

/** `Priority` 属性の値（Chromium 独自拡張）。出力時に先頭大文字へ正規化する */
export type Priority = "low" | "medium" | "high" | "Low" | "Medium" | "High";

/** `Set-Cookie` を組み立てるときの属性 */
export interface CookieOptions {
  /** `Domain` 属性。省略時はホスト限定 Cookie になる */
  domain?: string | undefined;
  /** `Path` 属性 */
  path?: string | undefined;
  /** `Expires` 属性。`toUTCString()` で出力する */
  expires?: Date | undefined;
  /** `Max-Age` 属性（秒）。安全な整数のみ。0 以下で即時失効 */
  maxAge?: number | undefined;
  /** `Secure` 属性 */
  secure?: boolean | undefined;
  /** `HttpOnly` 属性。ブラウザからは設定できない */
  httpOnly?: boolean | undefined;
  /** `SameSite` 属性。`none` のときは `secure` が必須 */
  sameSite?: SameSite | undefined;
  /** `Priority` 属性 */
  priority?: Priority | undefined;
  /** `Partitioned` 属性（CHIPS）。`secure` が必須 */
  partitioned?: boolean | undefined;
  /** 値のエンコード関数。既定は `encodeURIComponent` */
  encode?: ((value: string) => string) | undefined;
}

/** 削除用 `Set-Cookie` に指定できる属性。発行時と同じ `domain` / `path` を渡す必要がある */
export type DeletionOptions = Pick<
  CookieOptions,
  "domain" | "path" | "secure" | "httpOnly" | "sameSite" | "partitioned"
>;

/** `Cookie` ヘッダーを解析するときのオプション */
export interface ParseOptions {
  /** 値のデコード関数。既定は `decodeURIComponent`（失敗時は生の値を返す） */
  decode?: ((value: string) => string) | undefined;
  /** 同じ名前が複数あるときにどちらを採用するか。既定は `"first"` */
  duplicates?: "first" | "last" | undefined;
}

/** 解析済みの Cookie 名と値の組。存在しない名前を参照すると `undefined` になる */
export type CookieRecord = Record<string, string | undefined>;

/** `Set-Cookie` ヘッダーを解析した結果 */
export interface ParsedSetCookie {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  expires?: Date;
  maxAge?: number;
  secure: boolean;
  httpOnly: boolean;
  sameSite?: "lax" | "strict" | "none";
  priority?: "low" | "medium" | "high";
  partitioned: boolean;
}

/** `Set-Cookie` ヘッダーを解析するときのオプション */
export interface ParseSetCookieOptions {
  /** 値のデコード関数。既定はデコードしない（プロキシで中継するときに元の文字列を保つため） */
  decode?: ((value: string) => string) | undefined;
}

/** Cookie の同一性を決める要素。ブラウザはこの組が同じ Cookie を同一とみなして上書きする */
export type CookieIdentity = Pick<ParsedSetCookie, "name" | "domain" | "path"> &
  Partial<Pick<ParsedSetCookie, "partitioned">>;
