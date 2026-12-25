import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { parse, parseSetCookie, serialize } from "../../src/index.js";

// RFC 6265 の token に使える文字
const tokenChars = "!#$%&'*+-.^_`|~0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const cookieName = fc.string({ unit: fc.constantFrom(...tokenChars.split("")), minLength: 1, maxLength: 32 });

// 任意の Unicode 文字列（サロゲートペアの片割れは除く）。エンコード後に 4096 バイトを超えない長さにする
const cookieValue = fc.string({ unit: "grapheme", maxLength: 24 });

describe("serialize と parse の往復", () => {
  test("serialize した Cookie を parse すると元の名前と値に戻る", () => {
    fc.assert(
      fc.property(cookieName, cookieValue, (name, value) => {
        const header = serialize(name, value);
        const parsed = parse(header);
        expect(parsed[name]).toBe(value);
      })
    );
  });

  test("複数の Cookie を ; で連結しても各値が戻る", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(cookieName, { minLength: 1, maxLength: 5 }),
        fc.array(cookieValue, { minLength: 5, maxLength: 5 }),
        (names, values) => {
          const header = names.map((name, index) => serialize(name, values[index] ?? "")).join("; ");
          const parsed = parse(header);
          names.forEach((name, index) => {
            expect(parsed[name]).toBe(values[index] ?? "");
          });
        }
      )
    );
  });

  test("serialize した Set-Cookie を parseSetCookie すると名前・属性が戻る", () => {
    fc.assert(
      fc.property(
        cookieName,
        cookieValue,
        fc.option(fc.constantFrom("/", "/app", "/a/b"), { nil: undefined }),
        fc.option(fc.integer({ min: -1, max: 10_000_000 }), { nil: undefined }),
        fc.boolean(),
        fc.boolean(),
        (name, value, path, maxAge, secure, httpOnly) => {
          const header = serialize(name, value, { path, maxAge, secure, httpOnly, sameSite: "lax" });
          const parsed = parseSetCookie(header, { decode: decodeURIComponent });
          expect(parsed.name).toBe(name);
          expect(parsed.value).toBe(value);
          expect(parsed.path).toBe(path);
          expect(parsed.maxAge).toBe(maxAge);
          expect(parsed.secure).toBe(secure);
          expect(parsed.httpOnly).toBe(httpOnly);
          expect(parsed.sameSite).toBe("lax");
        }
      )
    );
  });
});
