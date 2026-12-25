# Contributing

## セットアップ

```bash
mise install
npm ci
```

## 開発コマンド

| コマンド                | 内容                                                   |
| ----------------------- | ------------------------------------------------------ |
| `npm run test`          | vitest（node / jsdom の 2 プロジェクト、型テスト含む） |
| `npm run lint`          | ESLint（型情報付き）                                   |
| `npm run typecheck`     | `tsc --noEmit`                                         |
| `npm run build`         | tsdown で ESM / CJS / 型定義を `dist/` に出力          |
| `npm run test:dist`     | ビルド後の成果物を ESM / CommonJS で読み込むテスト     |
| `npm run check:package` | publint と arethetypeswrong で exports と型解決を検証  |
| `npm run check:size`    | size-limit でバンドルサイズを検証                      |

## 変更の記録

機能追加・修正を行う PR では `npm run changeset` を実行し、生成されたファイルをコミットしてください。

## リリース

`Release` ワークフローを `main` で手動起動します。未リリースの changeset があればリリース PR（バージョンと CHANGELOG の更新）が作られ、
それをマージしてもう一度起動すると npm に公開されます。認証には npm の Trusted Publishing（OIDC）を使うので、トークンは不要です。

初回だけは npm にパッケージがまだ無いため、次の準備が必要です。

1. `npm run version` でバージョンを上げてコミットし、手元で `npm login` と `npm publish` を実行して公開する
2. npmjs.com のパッケージ設定で Trusted Publisher に GitHub Actions を追加する（リポジトリ名とワークフロー `release.yml` を指定）。
   Allowed actions では `npm publish` を許可する（既定は `npm stage publish` のみ）
3. GitHub の Settings > Actions > General で「Allow GitHub Actions to create and approve pull requests」を有効にする

リポジトリ名を変えたときは、`package.json` の `repository.url` と Trusted Publisher の設定も合わせてください。一致しないと公開に失敗します。

## 方針

- ランタイム依存はゼロを維持する
- 環境ごとのコードは `src/web` / `src/node` / `src/browser` に閉じ、`src/core` は純粋な文字列処理のみにする
- 例外は `TypeError` に統一し、メッセージで何が不正かを英語で示す。Cookie の値は含めない

## 既知の問題

- npm 10.9.x の arborist は `tsdown` のオプショナル peer 解決で `Cannot read properties of null (reading 'edgesOut')` を出して落ちることがある。
  `npm ci`（lock どおりの復元）は問題ないが、`tsdown` を追加・更新するときは `npm install -D tsdown@x.y.z --legacy-peer-deps` を使う。
