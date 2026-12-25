import { describe, expect, test } from "vitest";
import { isSameCookie, parseSetCookie, parseSetCookies, splitSetCookieHeader } from "../../src/index.js";

describe("splitSetCookieHeader", () => {
  test("カンマで結合された複数の Set-Cookie を分割する", () => {
    expect(splitSetCookieHeader("a=1; Path=/, b=2; HttpOnly")).toEqual(["a=1; Path=/", "b=2; HttpOnly"]);
  });

  test("Expires の日付に含まれるカンマでは分割しない", () => {
    const combined = "a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT, b=2; Expires=Fri, 02 Jan 2099 00:00:00 GMT; Path=/";
    expect(splitSetCookieHeader(combined)).toEqual([
      "a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT",
      "b=2; Expires=Fri, 02 Jan 2099 00:00:00 GMT; Path=/",
    ]);
  });

  test("1 本だけならそのまま返す", () => {
    expect(splitSetCookieHeader("a=1; Path=/")).toEqual(["a=1; Path=/"]);
  });

  test("空文字は空配列を返す", () => {
    expect(splitSetCookieHeader("")).toEqual([]);
    expect(splitSetCookieHeader("   ")).toEqual([]);
  });

  test("値に含まれるカンマの後に = が続かなければ分割しない", () => {
    expect(splitSetCookieHeader("list=a,b,c; Path=/")).toEqual(["list=a,b,c; Path=/"]);
  });

  test("空白を挟んだカンマ区切りも扱える", () => {
    expect(splitSetCookieHeader("a=1 ,  b=2 ,c=3")).toEqual(["a=1", "b=2", "c=3"]);
  });
});

describe("parseSetCookie", () => {
  test("名前・値・属性を構造体にする", () => {
    expect(
      parseSetCookie(
        "session=abc; Domain=example.com; Path=/; Expires=Wed, 02 Jan 2030 03:04:05 GMT; Max-Age=100; Secure; HttpOnly; SameSite=Lax; Priority=High; Partitioned"
      )
    ).toEqual({
      name: "session",
      value: "abc",
      domain: "example.com",
      path: "/",
      expires: new Date("2030-01-02T03:04:05Z"),
      maxAge: 100,
      secure: true,
      httpOnly: true,
      sameSite: "lax",
      priority: "high",
      partitioned: true,
    });
  });

  test("属性名は大文字小文字を区別しない", () => {
    expect(parseSetCookie("a=1; path=/; HTTPONLY; samesite=STRICT")).toMatchObject({
      path: "/",
      httpOnly: true,
      sameSite: "strict",
    });
  });

  test("属性の無い Cookie は secure / httpOnly / partitioned が false になる", () => {
    expect(parseSetCookie("a=1")).toEqual({
      name: "a",
      value: "1",
      secure: false,
      httpOnly: false,
      partitioned: false,
    });
  });

  test("値は既定でデコードしない", () => {
    expect(parseSetCookie("a=%E3%81%82").value).toBe("%E3%81%82");
    expect(parseSetCookie("a=%E3%81%82", { decode: decodeURIComponent }).value).toBe("あ");
  });

  test("値が空、または = が無い場合", () => {
    expect(parseSetCookie("a=; Path=/")).toMatchObject({ name: "a", value: "" });
    expect(parseSetCookie("nameless; Path=/")).toMatchObject({ name: "", value: "nameless" });
  });

  test("解釈できない Expires / Max-Age / SameSite / Priority は無視する", () => {
    const cookie = parseSetCookie("a=1; Expires=not-a-date; Max-Age=abc; SameSite=Weird; Priority=Urgent");
    expect(cookie.expires).toBeUndefined();
    expect(cookie.maxAge).toBeUndefined();
    expect(cookie.sameSite).toBeUndefined();
    expect(cookie.priority).toBeUndefined();
  });

  test("数字以外を含む Max-Age は無視し、負数は受け付ける", () => {
    expect(parseSetCookie("a=1; Max-Age=100abc").maxAge).toBeUndefined();
    expect(parseSetCookie("a=1; Max-Age=1.9").maxAge).toBeUndefined();
    expect(parseSetCookie("a=1; Max-Age=").maxAge).toBeUndefined();
    expect(parseSetCookie("a=1; Max-Age=-1").maxAge).toBe(-1);
  });

  test("未知の属性は無視する", () => {
    expect(parseSetCookie("a=1; Unknown=x; Path=/")).toMatchObject({ path: "/" });
  });

  test("値が空の Domain / Path は無視する", () => {
    const cookie = parseSetCookie("a=1; Domain=; Path=");
    expect(cookie.domain).toBeUndefined();
    expect(cookie.path).toBeUndefined();
  });
});

describe("parseSetCookies", () => {
  test("文字列の配列を解析する", () => {
    expect(parseSetCookies(["a=1; Path=/", "b=2"])).toMatchObject([
      { name: "a", value: "1", path: "/" },
      { name: "b", value: "2" },
    ]);
  });

  test("カンマ結合された文字列を分割して解析する", () => {
    expect(parseSetCookies("a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT, b=2")).toMatchObject([
      { name: "a", expires: new Date(0) },
      { name: "b", value: "2" },
    ]);
  });

  test("配列は 1 要素を 1 本とみなし、値にカンマと = を含んでいても分割しない", () => {
    expect(parseSetCookies(["data=a,b=c; Path=/; HttpOnly", "c=3"])).toMatchObject([
      { name: "data", value: "a,b=c", path: "/", httpOnly: true },
      { name: "c", value: "3" },
    ]);
  });

  test("null / undefined / 空配列は空配列を返す", () => {
    expect(parseSetCookies(null)).toEqual([]);
    expect(parseSetCookies(undefined)).toEqual([]);
    expect(parseSetCookies([])).toEqual([]);
  });
});

describe("isSameCookie", () => {
  test("名前・Domain・Path が一致すれば同一", () => {
    expect(
      isSameCookie({ name: "a", domain: "example.com", path: "/" }, { name: "a", domain: "example.com", path: "/" })
    ).toBe(true);
  });

  test("Domain は大文字小文字と先頭のドットを無視する", () => {
    expect(isSameCookie({ name: "a", domain: ".Example.com" }, { name: "a", domain: "example.com" })).toBe(true);
  });

  test("Domain / Path の省略は空として比較する", () => {
    expect(isSameCookie({ name: "a" }, { name: "a" })).toBe(true);
    expect(isSameCookie({ name: "a" }, { name: "a", path: "/" })).toBe(false);
    expect(isSameCookie({ name: "a", domain: "example.com" }, { name: "a" })).toBe(false);
  });

  test("Partitioned の有無が違えば別物", () => {
    expect(isSameCookie({ name: "a", partitioned: true }, { name: "a" })).toBe(false);
    expect(isSameCookie({ name: "a", partitioned: true }, { name: "a", partitioned: true })).toBe(true);
    expect(isSameCookie({ name: "a", partitioned: false }, { name: "a" })).toBe(true);
  });

  test("名前が違えば別物", () => {
    expect(isSameCookie({ name: "a", path: "/" }, { name: "b", path: "/" })).toBe(false);
  });
});
