# cookiesmith

[English](./README.md) | 日本語

Node.js、Web 標準の `Request` / `Response` / `Headers`、ブラウザのどこでも同じ API で使える、依存ゼロでフレームワークに依存しない Cookie ユーティリティです。

> 状態: プレリリース（0.x）。1.0 までは API が変わる可能性があります。

- **ランタイム依存ゼロ。** 純粋な文字列処理と薄いアダプタだけで構成しています。
- **どの実行環境でも同じ API。** Node の `http`、fetch 系の `Request` / `Response`、`document.cookie` に加え、渡された文脈から自動で振り分ける `universal` エントリを用意しています。
- **RFC 6265 の検証を内蔵。** Cookie 名は token であること、値はエンコード後に検査、`SameSite=None` と `Partitioned` には `Secure` を必須にし、`__Secure-` / `__Host-` プレフィックスの規則も強制します。
- **`Set-Cookie` を理解する。** `Set-Cookie` ヘッダーの解析、`Expires` の日付を壊さないカンマ結合ヘッダーの分割、レスポンスに既に積まれた同じ Cookie の置き換え（重複送信の防止）に対応しています。
- **型付きで tree-shaking 可能。** ESM と CommonJS の両ビルド、`.d.ts` 同梱、`sideEffects: false`、サブパス export により、import した分だけが出荷されます。

## インストール

```bash
npm install cookiesmith
```

サーバー側は Node.js 22 以上が必要です。ブラウザ向けビルドは ES2022 をターゲットにしています。

## エントリポイント

| import                  | 動作環境                                                       | 提供するもの                                                                                                     |
| ----------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `cookiesmith`           | どこでも                                                       | `parse`、`serialize`、`serializeDeletion`、`parseSetCookie`、`parseSetCookies`、`splitSetCookieHeader`、検証関数 |
| `cookiesmith/web`       | `Headers` がある環境（Node 22+、Deno、Bun、Workers、ブラウザ） | `Request` / `Headers` からの読み取り、`Response` / `Headers` への `Set-Cookie` 追記                              |
| `cookiesmith/node`      | Node.js                                                        | `http.IncomingMessage` からの読み取り、`http.ServerResponse` への書き込み                                        |
| `cookiesmith/browser`   | ブラウザ                                                       | `document.cookie` の読み書き                                                                                     |
| `cookiesmith/universal` | どこでも                                                       | 渡された文脈に応じて `web` / `node` / `browser` に振り分ける単一 API                                             |

## クイックスタート

### Node.js の `http`

```ts
import { createServer } from "node:http";
import { deleteCookie, getCookie, setCookie } from "cookiesmith/node";

createServer((req, res) => {
  const session = getCookie(req, "session");

  setCookie(res, "session", "abc123", {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24,
  });

  // 発行時と同じ path / domain を渡す
  deleteCookie(res, "session", { path: "/" });

  res.end(session ?? "guest");
}).listen(3000);
```

### Web 標準の `Request` / `Response`

```ts
import { getCookies, setCookie } from "cookiesmith/web";

export default {
  fetch(request: Request): Response {
    const { theme = "light" } = getCookies(request);
    const response = new Response(`theme: ${theme}`);
    setCookie(response, "theme", theme, { path: "/", secure: true, sameSite: "lax" });
    return response;
  },
};
```

### ブラウザ

```ts
import { deleteCookie, getCookie, setCookie } from "cookiesmith/browser";

setCookie("theme", "dark", { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
getCookie("theme"); // "dark"
deleteCookie("theme", { path: "/" });
```

ブラウザでは `httpOnly: true` を指定すると例外になります。`document.cookie` への HttpOnly 付きの代入はブラウザが黙って無視するためです。

### universal（SSR とブラウザで同じコードを使う）

```ts
import { deleteCookie, getCookie, type CookieContextInput } from "cookiesmith/universal";

// Next.js の getServerSideProps（{ req, res }）、Express（{ req, res }）、Koa（ctx）、
// fetch ハンドラ（{ req: Request, res: Response }）、ブラウザ（ctx 無し）のどこからでも呼べる
export const isLoggedIn = (ctx?: CookieContextInput) => getCookie(ctx, "session") !== undefined;

export const clearSession = (ctx?: CookieContextInput) => {
  deleteCookie(ctx, "session", { path: "/" });
};
```

読み取りの優先順位は「`ctx.req`（または `ctx` 自体が Node の `IncomingMessage`、`Request`、`Headers` のときはそれ）→ リクエストもレスポンスも渡されておらず、ブラウザで動いていれば `document.cookie` → 空オブジェクト」です。リクエストを渡したときは、そこに Cookie が無くても `document.cookie` は読みません。書き込みは、`ctx.res` が Node の `ServerResponse` か Web の `Response` / `Headers` ならそこへ行います。`document.cookie` に書くのは、リクエストもレスポンスも渡されておらず、ブラウザで動いているときだけです。書き込み先が無いときや、`onHeadersSent` が `"warn"` / `"ignore"` でヘッダー送信済みのため書き込めなかったときは、`setCookie` / `deleteCookie` が `false` を返します。

## core API

```ts
import {
  parse,
  serialize,
  serializeDeletion,
  parseSetCookie,
  parseSetCookies,
  splitSetCookieHeader,
  isSameCookie,
} from "cookiesmith";

parse("a=1; b=%E3%81%82"); // { a: "1", b: "あ" }
parse("dup=1; dup=2", { duplicates: "last" }); // { dup: "2" }

serialize("session", "abc 123", { path: "/", httpOnly: true, secure: true, sameSite: "lax" });
// "session=abc%20123; Path=/; HttpOnly; Secure; SameSite=Lax"

serializeDeletion("session", { path: "/" });
// "session=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"

parseSetCookie("session=abc; Path=/; HttpOnly; SameSite=Lax");
// { name: "session", value: "abc", path: "/", httpOnly: true, secure: false, partitioned: false, sameSite: "lax" }

splitSetCookieHeader("a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT, b=2");
// ["a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT", "b=2"]
```

### `parse(header, options?)`

`Cookie` リクエストヘッダーをオブジェクトに変換します。

- 値は `decodeURIComponent` で 1 回だけデコードします。デコードに失敗した場合は生の値を残します。`decode` で差し替えられます。
- 同じ名前が複数あるときは既定で最初の値を採用します（`duplicates: "first"`）。`cookie` パッケージやブラウザと同じ挙動です。
- 値の型は `string | undefined` なので、Cookie が無い場合の考慮漏れを TypeScript が検出します。
- 戻り値は prototype を持たないオブジェクトなので、`__proto__` や `constructor` という名前でも安全です。

### `serialize(name, value, options?)`

`Set-Cookie` ヘッダーの値を組み立てます。属性は Max-Age、Domain、Path、Expires、HttpOnly、Secure、Partitioned、Priority、SameSite の順で出力します。

| オプション    | 型                            | 備考                                                                       |
| ------------- | ----------------------------- | -------------------------------------------------------------------------- |
| `domain`      | `string`                      | ホスト名のみ（スキームやポートは不可）。省略するとホスト限定 Cookie になる |
| `path`        | `string`                      | `/` で始まること                                                           |
| `expires`     | `Date`                        | 有効な日付であること                                                       |
| `maxAge`      | `number`                      | 安全な整数の秒数。`0` 以下で即時失効                                       |
| `secure`      | `boolean`                     |                                                                            |
| `httpOnly`    | `boolean`                     |                                                                            |
| `sameSite`    | `"lax" \| "strict" \| "none"` | 大文字小文字は問わない。`none` には `secure: true` が必要                  |
| `priority`    | `"low" \| "medium" \| "high"` | Chromium の `Priority` 属性                                                |
| `partitioned` | `boolean`                     | CHIPS。`secure: true` が必要                                               |
| `encode`      | `(value: string) => string`   | 既定は `encodeURIComponent`。差し替えても結果は検証される                  |

規則に反すると `TypeError` になります。

- 名前が RFC 6265 の token でない（空白、制御文字、`;` `,` `=` `"` などの区切り文字を含む）
- エンコード後の値に `cookie-octet` 以外の文字がある（空白、`"`、`,`、`;`、`\`、制御文字）
- 名前とエンコード後の値の合計が、ブラウザの受け付ける 4096 バイトを超える
- `domain` がホスト名でない、または `path` が `/` で始まらないか、制御文字や `;` を含む
- 値をエンコードできない（対になっていないサロゲートなど）
- `expires` が不正な `Date`、または `maxAge` が安全な整数でない
- `sameSite` / `priority` が上記の値のいずれでもない
- `sameSite: "none"` や `partitioned: true` なのに `secure: true` が無い
- `__Secure-` プレフィックスなのに `secure` が無い、`__Host-` プレフィックスなのに `secure` + `path: "/"` + `domain` 無しを満たさない（プレフィックスはブラウザと同じく大文字小文字を区別せずに判定）

### `serializeDeletion(name, options?)`

Cookie を削除する `Set-Cookie` の値を返します。値を空にし、`Max-Age=0` と 1970 年の `Expires` を付けます。ブラウザは名前・Domain・Path の組で Cookie を同一視するため、発行時と同じ `domain` / `path` を渡してください。

### `parseSetCookie(header, options?)`、`parseSetCookies(headers, options?)`、`splitSetCookieHeader(combined)`

1 本または複数の `Set-Cookie` ヘッダーを `{ name, value, domain?, path?, expires?, maxAge?, secure, httpOnly, sameSite?, priority?, partitioned }` に変換します。プロキシがそのまま中継できるように、値は既定では**デコードしません**。必要なら `decode` を渡してください。`splitSetCookieHeader` は、古い `headers.get("set-cookie")` が返すカンマ結合の文字列を、`Expires` の日付の中では分割せずに 1 本ずつに分けます。`parseSetCookies` は文字列を渡したときだけこの分割を行い、配列（`headers.getSetCookie()` の結果など）は 1 要素を 1 本として扱います。

### `isSameCookie(a, b)`

2 つの Cookie が同じ名前・Domain（大文字小文字を区別せず、先頭のドットを無視）・Path を持ち、`Partitioned` の有無も一致するとき `true` を返します（ブラウザは Partitioned の有無が違う Cookie を別々に保存するため）。アダプタが「既に積まれた `Set-Cookie` を重複追加せず置き換える」判定に使っている規則です。

## アダプタに関する注意

- **積まれた Cookie の置き換え。** `web` と `node` の `setCookie` / `deleteCookie` は、レスポンスに既にある `Set-Cookie` を読み、`isSameCookie` で同じと判定されるものを取り除いてから追記します。後から書いたものが勝ちます。
- **Node の `headersSent`。** `cookiesmith/node` はヘッダー送信済みのとき例外を投げます。`onHeadersSent: "warn"` または `"ignore"` で変更できます。メッセージには Cookie の名前だけを含め、値は含めません。
- **変更不可の `Headers`。** `fetch()` が返した `Response` のヘッダーへの書き込みは、プラットフォームの制約により例外になります。新しい `Response` を作ってください。
- **ブラウザは `Set-Cookie` を隠す。** ブラウザの `fetch()` が返す `Response` に対する `getSetCookies()` は常に空です。ブラウザがそのヘッダーを取り除くためです。
- **`CookieStore`。** `isCookieStoreSupported()` で非同期の `CookieStore` API の有無を判定できますが、このライブラリはそれをラップしません。

## 比較

| ライブラリ         | 依存 | Node `http`  | `Request` / `Response` | `document.cookie` | `Set-Cookie` 解析          | 積まれた Cookie の置換 |
| ------------------ | ---- | ------------ | ---------------------- | ----------------- | -------------------------- | ---------------------- |
| cookiesmith        | 0    | 対応         | 対応                   | 対応              | 対応                       | 対応                   |
| `cookie`           | 0    | 文字列のみ   | 文字列のみ             | 文字列のみ        | 1 本の解析のみ（分割なし） | 非対応                 |
| `nookies`          | 2    | 対応         | 非対応                 | 対応              | set-cookie-parser 経由     | 対応                   |
| `cookies-next`     | 1    | Next.js のみ | Next.js のみ           | 対応              | 非対応                     | 非対応                 |
| `universal-cookie` | 1    | 読み取りのみ | 非対応                 | 対応              | 非対応                     | 非対応                 |

## 貢献

[CONTRIBUTING.md](./CONTRIBUTING.md) を参照してください。

## ライセンス

[Apache-2.0](./LICENSE)
