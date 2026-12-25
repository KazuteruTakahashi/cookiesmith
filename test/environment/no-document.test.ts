import { describe, expect, test } from "vitest";
import * as browser from "../../src/browser/index.js";
import * as universal from "../../src/universal/index.js";

// Node 環境（document / window / navigator が無い）でブラウザ向け API を呼んだときの振る舞い

describe("document が無い環境での cookiesmith/browser", () => {
  test("getCookies は空オブジェクトを返す", () => {
    expect(browser.getCookies()).toEqual({});
    expect(browser.getCookie("a")).toBeUndefined();
  });

  test("setCookie / deleteCookie は例外", () => {
    expect(() => {
      browser.setCookie("a", "1");
    }).toThrow(/document/);
    expect(() => {
      browser.deleteCookie("a");
    }).toThrow(/document/);
  });

  test("areCookiesEnabled と isCookieStoreSupported は false", () => {
    expect(browser.areCookiesEnabled()).toBe(false);
    expect(browser.isCookieStoreSupported()).toBe(false);
  });
});

describe("document が無い環境での cookiesmith/universal", () => {
  test("ctx が無ければ読み取りは空、書き込みは false", () => {
    expect(universal.getCookies()).toEqual({});
    expect(universal.setCookie(undefined, "a", "1")).toBe(false);
  });
});
