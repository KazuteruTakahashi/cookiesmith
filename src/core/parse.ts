import type { CookieRecord, ParseOptions } from "./types.js";

/**
 * 既定のデコード関数。`decodeURIComponent` が失敗したら元の値を返す
 */
export function defaultDecode(value: string): string {
  if (!value.includes("%")) {
    return value;
  }
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** 両端が二重引用符なら取り除く（RFC 6265 の cookie-value は DQUOTE で囲める） */
function unquote(value: string): string {
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1);
  }
  return value;
}

/**
 * `Cookie` リクエストヘッダー（`a=1; b=2`）を名前と値のオブジェクトに変換する
 *
 * - `=` を含まない断片と名前が空の断片は無視する
 * - 値は {@link ParseOptions.decode}（既定は `decodeURIComponent`）で 1 回デコードする
 * - 同じ名前が複数あるときは既定で最初の値を採用する（{@link ParseOptions.duplicates}）
 * - 戻り値は prototype を持たないオブジェクトなので、`__proto__` などの名前でも安全に扱える
 *
 * @example
 * parse("session=abc; theme=dark") // => { session: "abc", theme: "dark" }
 */
export function parse(header: string | null | undefined, options: ParseOptions = {}): CookieRecord {
  const result: CookieRecord = Object.create(null) as CookieRecord;
  if (!header) {
    return result;
  }

  const decode = options.decode ?? defaultDecode;
  const keepLast = options.duplicates === "last";

  for (const segment of header.split(";")) {
    const separator = segment.indexOf("=");
    if (separator === -1) {
      continue;
    }
    const name = segment.slice(0, separator).trim();
    if (name === "" || (!keepLast && Object.hasOwn(result, name))) {
      continue;
    }
    const value = unquote(segment.slice(separator + 1).trim());
    result[name] = decode(value);
  }

  return result;
}
