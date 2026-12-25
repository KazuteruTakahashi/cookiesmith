// ビルド後の成果物を、利用者と同じ `cookiesmith/*` の名前で ESM / CommonJS の両方から読み込む。
// `npm run build` の後に `npm run test:dist` で実行する
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, test } from "node:test";

const require = createRequire(import.meta.url);

/** import パスごとに公開している関数 */
const EXPORTS = {
  cookiesmith: [
    "assertCookieAttribute",
    "assertCookieName",
    "assertCookieOptions",
    "assertCookieValue",
    "defaultDecode",
    "isSameCookie",
    "parse",
    "parseSetCookie",
    "parseSetCookies",
    "serialize",
    "serializeDeletion",
    "splitSetCookieHeader",
  ],
  "cookiesmith/web": ["deleteCookie", "getCookie", "getCookies", "getSetCookies", "setCookie"],
  "cookiesmith/node": ["deleteCookie", "getCookie", "getCookies", "getSetCookies", "setCookie"],
  "cookiesmith/browser": [
    "areCookiesEnabled",
    "deleteCookie",
    "getCookie",
    "getCookies",
    "isCookieStoreSupported",
    "setCookie",
  ],
  "cookiesmith/universal": ["deleteCookie", "getCookie", "getCookies", "setCookie"],
};

const loaders = {
  ESM: (path) => import(path),
  // path は上の EXPORTS に書いた固定値だけ
  // eslint-disable-next-line security/detect-non-literal-require
  CommonJS: (path) => Promise.resolve(require(path)),
};

test("package.json の exports をすべて検証対象にしている", () => {
  const { name, exports } = require("cookiesmith/package.json");
  const paths = Object.keys(exports).filter((path) => path !== "./package.json");
  assert.deepEqual(paths.map((path) => path.replace(/^\./, name)).sort(), Object.keys(EXPORTS).sort());
});

for (const [format, load] of Object.entries(loaders)) {
  describe(format, () => {
    for (const [path, names] of Object.entries(EXPORTS)) {
      test(`${path} が想定どおりの関数を公開する`, async () => {
        const module = await load(path);
        assert.deepEqual(Object.keys(module).sort(), names);
        for (const name of names) {
          assert.equal(typeof module[name], "function", name);
        }
      });
    }

    test("Cookie を読み書きできる", async () => {
      const { parse, serialize } = await load("cookiesmith");
      const universal = await load("cookiesmith/universal");
      assert.equal(serialize("a", "あ", { path: "/" }), "a=%E3%81%82; Path=/");
      assert.equal(parse("a=%E3%81%82")["a"], "あ");

      const headers = new globalThis.Headers();
      const ctx = { req: { headers: { cookie: "a=1" } }, res: headers };
      assert.equal(universal.getCookie(ctx, "a"), "1");
      assert.equal(universal.setCookie(ctx, "b", "2"), true);
      assert.deepEqual(headers.getSetCookie(), ["b=2"]);
    });
  });
}
