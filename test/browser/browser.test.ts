import { beforeEach, describe, expect, test } from "vitest";
import {
  areCookiesEnabled,
  deleteCookie,
  getCookie,
  getCookies,
  isCookieStoreSupported,
  setCookie,
} from "../../src/browser/index.js";

const clearDocumentCookies = () => {
  for (const pair of document.cookie.split(";")) {
    const name = pair.split("=")[0]?.trim();
    if (name) {
      document.cookie = `${name}=; Max-Age=0; Path=/`;
      document.cookie = `${name}=; Max-Age=0`;
    }
  }
};

beforeEach(() => {
  clearDocumentCookies();
});

describe("browser / getCookies・getCookie", () => {
  test("document.cookie を解析する", () => {
    document.cookie = "session=abc";
    document.cookie = "attr=%2541%3A%3Aexample";
    expect(getCookies()).toEqual({ session: "abc", attr: "%41::example" });
    expect(getCookie("session")).toBe("abc");
    expect(getCookie("missing")).toBeUndefined();
  });

  test("Cookie が無ければ空オブジェクト", () => {
    expect(getCookies()).toEqual({});
  });
});

describe("browser / setCookie・deleteCookie", () => {
  test("document.cookie に書き込む", () => {
    setCookie("session", "abc 123", { path: "/", sameSite: "lax" });
    expect(document.cookie).toContain("session=abc%20123");
    expect(getCookie("session")).toBe("abc 123");
  });

  test("httpOnly を指定すると例外", () => {
    expect(() => {
      setCookie("a", "1", { httpOnly: true });
    }).toThrow(TypeError);
    expect(() => {
      deleteCookie("a", { httpOnly: true });
    }).toThrow(TypeError);
  });

  test("deleteCookie で削除される", () => {
    setCookie("session", "abc", { path: "/" });
    expect(document.cookie).toContain("session=abc");
    deleteCookie("session", { path: "/" });
    expect(document.cookie).not.toContain("session");
  });
});

describe("browser / 環境判定", () => {
  test("jsdom では Cookie が有効", () => {
    expect(areCookiesEnabled()).toBe(true);
  });

  test("jsdom には CookieStore が無い", () => {
    expect(isCookieStoreSupported()).toBe(false);
  });
});
