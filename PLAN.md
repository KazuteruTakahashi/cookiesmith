# cookiesmith 開発プラン（初版 2026-09-09）

## 背景と目的

**フレームワーク非依存・依存ゼロ**の Cookie ライブラリを作る。

- Node.js 本体と Next.js（Pages Router）には「ブラウザ側の読み書き」「Set-Cookie の組み立て」を賄う標準機能がない
- 既存ライブラリは、`cookie`（parse / serialize のみ）、`nookies` / `cookies-next`（Next 専用・個人メンテ）、
  `universal-cookie`（`cookie` 依存・クラスベース）と、どれも「依存ゼロで環境を横断する薄い関数群」の位置を埋めていない

### ゴール

1. RFC 6265 / 6265bis に沿った parse / serialize / Set-Cookie 解析を、外部依存なしで提供する
2. Node `http`、Web 標準 `Request` / `Response` / `Headers`、ブラウザ `document.cookie` を同じ API で扱える
3. ESM / CJS 両対応、TypeScript の型同梱、tree-shaking 可能、サブパス export で必要な部分だけ読み込める
4. `{ req, res }` 形式の `ctx` を渡すだけで、SSR とブラウザの両方から読み書きできる API を提供する

### 非ゴール（v1 では扱わない）

- 署名付き Cookie・暗号化（v2 候補。Web Crypto で依存ゼロのまま実装可能）
- フレームワーク別アダプタ（Next.js / Hono / Express）。v1 は README の利用例で示すに留める
- ブラウザ `CookieStore` API の完全対応（Safari 未対応のため feature detection と最小ラッパーのみ）

---

## パッケージ構成

パッケージ名は `cookiesmith`（2026-12-25 に npm で未使用を確認、スコープ無し）。

```
cookiesmith/
├── src/
│   ├── core/
│   │   ├── parse.ts            # Cookie ヘッダー → オブジェクト
│   │   ├── serialize.ts        # name/value/options → Set-Cookie 文字列
│   │   ├── set-cookie.ts       # Set-Cookie 文字列 → 構造体、複数 Set-Cookie の分割・結合
│   │   ├── validate.ts         # RFC 準拠の name / value / 属性の検証
│   │   ├── types.ts            # CookieOptions, ParsedSetCookie, SameSite, Priority ...
│   │   └── index.ts
│   ├── web/                    # Headers / Request / Response（fetch 標準）
│   ├── node/                   # http.IncomingMessage / http.ServerResponse
│   ├── browser/                # document.cookie（+ CookieStore の feature detection）
│   ├── universal/              # ctx を見て web / node / browser に振り分ける nookies 互換の薄い層
│   └── index.ts                # core を再 export
├── test/                       # vitest（node 環境 + jsdom 環境、型テスト）
├── docs/                       # typedoc 出力、設計メモ
├── examples/                   # Node http / fetch(Hono 等) / ブラウザ / Next.js Pages Router
├── .changeset/
├── .github/workflows/          # ci.yml（lint / typecheck / test / build / publint）、release.yml
├── .mise.toml                  # node 22.x / npm 10.x
├── package.json                # exports マップ（"." / "./web" / "./node" / "./browser" / "./universal"）
├── tsconfig.json / tsconfig.build.json
├── eslint.config.mjs / .prettierrc
├── vitest.config.ts
├── LICENSE（Apache-2.0）
└── README.md / CHANGELOG.md / CONTRIBUTING.md
```

### サブパス export と依存関係

| サブパス                | 依存先                   | 実行環境                                                                   |
| ----------------------- | ------------------------ | -------------------------------------------------------------------------- |
| `cookiesmith` (core)    | なし                     | どこでも（純粋な文字列処理）                                               |
| `cookiesmith/web`       | core                     | Web 標準 `Headers` があればどこでも（Node 18+, Deno, Bun, Edge, ブラウザ） |
| `cookiesmith/node`      | core                     | Node.js（`node:http` の型のみ参照。実行時 import はしない）                |
| `cookiesmith/browser`   | core                     | ブラウザ                                                                   |
| `cookiesmith/universal` | core, web, node, browser | どこでも（実行時に振り分け）                                               |

`sideEffects: false`、各サブパスは `import` / `require` / `types` の 3 条件を持つ `exports` を定義する。

---

## API 設計（v1）

### core

```ts
// Cookie ヘッダーの解析
parse(header: string | undefined, options?: {
  decode?: (value: string) => string;         // 既定: decodeURIComponent（失敗時は生値）
  duplicates?: "first" | "last";              // 既定: "first"（cookie パッケージ・nookies と同じ）
}): Record<string, string>;

// Set-Cookie 文字列の組み立て
serialize(name: string, value: string, options?: CookieOptions): string;

interface CookieOptions {
  domain?: string;
  path?: string;
  expires?: Date;
  maxAge?: number;
  secure?: boolean;
  httpOnly?: boolean;
  sameSite?: "lax" | "strict" | "none" | "Lax" | "Strict" | "None";
  priority?: "low" | "medium" | "high";        // Chrome の Priority 属性
  partitioned?: boolean;                        // CHIPS
  encode?: (value: string) => string;           // 既定: encodeURIComponent
}

// 削除用の Set-Cookie 文字列（value 空・Max-Age=0・Expires=1970）
serializeDeletion(name: string, options?: Pick<CookieOptions, "domain" | "path" | "secure" | "sameSite" | "partitioned">): string;

// Set-Cookie ヘッダーの解析（プロキシ・BFF・テストで使う）
parseSetCookie(header: string): ParsedSetCookie;              // 1 本
parseSetCookies(headers: string | string[]): ParsedSetCookie[];  // 複数（カンマ結合された 1 本も Expires の日付を壊さず分割）
splitSetCookieHeader(combined: string): string[];

// 検証（serialize が内部で使う。単体でも公開）
assertCookieName(name: string): void;        // RFC 6265 token
assertCookieAttribute(label: string, value: string): void;  // CTL / ";" 禁止
```

検証ルール（すべて `TypeError`）:

- name は RFC 6265 の token（制御文字・区切り文字・空白・`=` を含まない）
- encode 後の value が cookie-octet の範囲外なら拒否（`encode` を差し替えたときの安全網）
- `domain` / `path` に制御文字・`;` を含まない
- `expires` が Invalid Date でない、`maxAge` が有限の整数
- `sameSite: "none"` は `secure: true` を必須にする（オプションで警告に緩和可）
- `__Secure-` プレフィックスは `secure` 必須、`__Host-` は `secure` + `path: "/"` + `domain` 無しを必須
- `partitioned` は `secure` 必須

### web（Headers / Request / Response）

```ts
getCookies(input: Headers | Request): Record<string, string>;
getCookie(input: Headers | Request, name: string): string | undefined;

// Response / Headers への Set-Cookie 追記。同じ (name, domain, path) は後勝ちで上書き
setCookie(target: Headers | Response, name: string, value: string, options?: CookieOptions): void;
deleteCookie(target: Headers | Response, name: string, options?: CookieOptions): void;
getSetCookies(source: Headers | Response): ParsedSetCookie[];   // headers.getSetCookie() が無い環境も吸収
```

### node（http）

```ts
getCookies(req: IncomingMessage): Record<string, string>;
getCookie(req: IncomingMessage, name: string): string | undefined;
setCookie(res: ServerResponse, name: string, value: string, options?: CookieOptions): void;   // headersSent なら例外（オプションで warn）
deleteCookie(res: ServerResponse, name: string, options?: CookieOptions): void;
```

`res.getHeader("Set-Cookie")` の既存値を `parseSetCookies` で読み、同じ (name, domain, path) を置き換えてから `setHeader` する（nookies が `set-cookie-parser` で行っていた重複排除を依存ゼロで再現）。

### browser（document.cookie）

```ts
getCookies(): Record<string, string>;
getCookie(name: string): string | undefined;
setCookie(name: string, value: string, options?: CookieOptions): void;   // httpOnly 指定は例外
deleteCookie(name: string, options?: CookieOptions): void;
isCookieStoreSupported(): boolean;                                        // CookieStore API の有無
```

### universal（nookies 互換の入口）

```ts
type CookieContext =
  | { req?: IncomingMessage | Request | { headers: { cookie?: string } }; res?: ServerResponse | Response | Headers }
  | Request | Headers
  | null | undefined;

getCookies(ctx?: CookieContext): Record<string, string>;
getCookie(ctx: CookieContext, name: string): string | undefined;
setCookie(ctx: CookieContext, name: string, value: string, options?: CookieOptions): void;
deleteCookie(ctx: CookieContext, name: string, options?: CookieOptions): void;
```

振り分け順は「`ctx.req` / `ctx.res` があればサーバー（Node か Web かは duck typing で判定）→ ブラウザなら `document.cookie` → それ以外は空・何もしない」。
Next.js の `getServerSideProps` の ctx（`{ req: IncomingMessage, res: ServerResponse }`）はそのまま渡せる。

---

## 技術選定

| 項目           | 選定                                                                                                                                                           | 理由                                                                              |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 言語           | TypeScript 5.x, `strict` + `exactOptionalPropertyTypes` + `noUncheckedIndexedAccess`                                                                           | 型の厳しさをライブラリ品質に直結させる                                            |
| ビルド         | tsdown（または tsup）                                                                                                                                          | ESM + CJS + d.ts を 1 コマンドで生成。設定が小さい                                |
| 対応 Node      | `>=22`（Node 20 は 2026-04 に EOL）                                                                                                                            | `Headers.getSetCookie` が標準で使える                                             |
| テスト         | vitest（`environment: node` と `jsdom` の 2 プロジェクト）、`expectTypeOf` で型テスト、fast-check で `parse(serialize(x))` の往復テスト                        | Jest より ESM と TS の扱いが楽。ブラウザ環境は jsdom で `document.cookie` を検証  |
| Lint / Format  | ESLint 10 flat config + typescript-eslint + eslint-plugin-security + eslint-config-prettier、Prettier 3（printWidth 120, trailingComma es5, organize-imports） | 体裁を自動で統一し、レビューの負担を減らす                                        |
| パッケージ検証 | publint、@arethetypeswrong/cli、size-limit                                                                                                                     | exports マップと型解決の壊れを CI で検出。サイズ上限（core 2 KB gzip 目安）を守る |
| バージョニング | changesets                                                                                                                                                     | PR 単位で変更を記録し、CHANGELOG と semver を自動化                               |
| CI             | GitHub Actions（Node 22 / 24 / 26 マトリクス、lint → typecheck → test → build → publint）                                                                      | 公開先が決まったら release.yml で `npm publish --provenance`                      |
| ランタイム管理 | mise（node 22.x / npm 10.x）                                                                                                                                   | Node / npm のバージョンを固定する                                                 |
| ライセンス     | MIT 想定                                                                                                                                                       | 公開方針が決まるまで LICENSE は仮置き                                             |

---

## 作業計画（ストーリーポイント: 0.25 / 0.5 / 1.0 / 2.0）

### 0. リポジトリ初期化 [1.0]

- [x] `git init`、`.mise.toml`、`package.json`（name / exports / files / engines / sideEffects）[0.25]
- [x] tsconfig（strict 系フラグ全部）、tsdown 設定、ESM / CJS 両方の出力確認 [0.25]
- [x] ESLint / Prettier を設定 [0.25]
- [x] vitest（node / jsdom の 2 プロジェクト）、GitHub Actions ci.yml、LICENSE / README 骨子 [0.25]

### 1. core 実装 [2.0]

- [x] `types.ts`、`validate.ts`（RFC 6265 token 検証、プレフィックス規則、SameSite=None + Secure）[0.5]
- [x] `parse.ts`（decode 差し替え、duplicates 方針、引用符除去）[0.25]
- [x] `serialize.ts` / `serializeDeletion`（Priority / Partitioned を含む全属性）[0.5]
- [x] `set-cookie.ts`（1 本の解析、複数の分割、Expires のカンマを壊さない splitter）[0.5]
- [x] テスト: `cookie` / `set-cookie-parser` のテストベクタを移植、fast-check で往復テスト、型テスト [0.25]

### 2. 環境アダプタ [2.0]

- [x] `web/`（Headers / Request / Response、`getSetCookie` 非対応環境のフォールバック、同一 (name, domain, path) の置き換え）[0.5]
- [x] `node/`（IncomingMessage / ServerResponse、`headersSent` ガード、既存 Set-Cookie との重複排除）[0.5]
- [x] `browser/`（document.cookie、httpOnly 拒否、CookieStore の feature detection）[0.25]
- [x] `universal/`（ctx の duck typing 振り分け。nookies と同じ `ctx` 形式で使えることを確認）[0.5]
- [x] 各アダプタのテスト（jsdom、`node:http` のモック、`new Headers()`）[0.25]

### 3. 品質・ドキュメント [1.0]

- [x] publint / attw / size-limit を CI に組み込み、exports の全サブパスを検証 [0.25]
- [x] カバレッジ閾値（core 100%、アダプタ 90%）[0.25]
- [x] README（英語 + 日本語）、`examples/`（Node http / fetch 系 / ブラウザ / Next.js Pages Router）、typedoc [0.5]

### 4. リリース準備 [0.5]

- [x] changesets 導入、`0.1.0` の `npm pack` と `npm publish --dry-run` [0.25]
- [x] パッケージ名・スコープ・ライセンス・公開先（npmjs / GitHub Packages）の確定、release.yml [0.25]

合計: 約 6.5 SP

### v2 候補（今回は着手しない）

- 署名付き Cookie（HMAC-SHA256、Web Crypto、鍵ローテーション対応）
- ブラウザ `CookieStore` の change イベント購読
- フレームワーク別アダプタを別パッケージとして提供（`cookiesmith-next` など）
- Cookie 名ごとの型付きスキーマ（`defineCookie({ name, parse, serialize })`）

---

## 決定事項（2026-09-09）

1. **公開方針**: npm への OSS 公開を目標とする
2. **ライセンス**: Apache-2.0
3. **パッケージ名**: `cookiesmith`（スコープ無し）。当初の `omnicookie` は 2026-12-21 に npm で他者が公開したため、2026-12-25 に変更
4. **モジュール形式**: ESM + CJS の両対応（Jest など CJS 前提の環境でも使えるようにするため）
5. **リポジトリのホスト**: GitHub。release.yml は手動起動とし、npm の Trusted Publishing で公開する（手順は CONTRIBUTING.md）

## 参考にする既存実装

- `cookie`（jshttp）: parse / serialize の検証ロジックとテストベクタ
- `set-cookie-parser`: Set-Cookie の分割アルゴリズム（Expires 内のカンマの扱い）
- `@edge-runtime/cookies`: `RequestCookies` / `ResponseCookies` の Headers ベース API 形状
