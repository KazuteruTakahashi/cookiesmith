import { describe, expect, test } from "vitest";
import { deleteCookie, getCookie, getCookies, getSetCookies, setCookie } from "../../src/web/index.js";

describe("web / getCookies・getCookie", () => {
  test("Headers から Cookie を読む", () => {
    const headers = new Headers({ cookie: "session=abc; theme=dark" });
    expect(getCookies(headers)).toEqual({ session: "abc", theme: "dark" });
    expect(getCookie(headers, "theme")).toBe("dark");
    expect(getCookie(headers, "missing")).toBeUndefined();
  });

  test("Request から Cookie を読む", () => {
    const request = new Request("https://example.com/", { headers: { cookie: "session=%E3%81%82" } });
    expect(getCookies(request)).toEqual({ session: "あ" });
  });

  test("Cookie ヘッダーが無ければ空オブジェクト", () => {
    expect(getCookies(new Headers())).toEqual({});
  });
});

describe("web / setCookie・deleteCookie", () => {
  test("Headers に Set-Cookie を追記する", () => {
    const headers = new Headers();
    setCookie(headers, "session", "abc", { path: "/", httpOnly: true, secure: true, sameSite: "lax" });
    expect(headers.getSetCookie()).toEqual(["session=abc; Path=/; HttpOnly; Secure; SameSite=Lax"]);
  });

  test("Response の headers にも書ける", () => {
    const response = new Response(null);
    setCookie(response, "a", "1");
    expect(response.headers.getSetCookie()).toEqual(["a=1"]);
  });

  test("別の Cookie は追記し、同じ名前・Domain・Path は後勝ちで置き換える", () => {
    const headers = new Headers();
    setCookie(headers, "a", "1", { path: "/" });
    setCookie(headers, "b", "2", { path: "/" });
    setCookie(headers, "a", "3", { path: "/" });
    expect(headers.getSetCookie()).toEqual(["b=2; Path=/", "a=3; Path=/"]);
  });

  test("値にカンマと = を含む既存の Set-Cookie を分割しない", () => {
    const existing = "data=a,b=c; Path=/; HttpOnly; Secure";
    const headers = new Headers();
    headers.append("set-cookie", existing);
    setCookie(headers, "x", "1");
    expect(headers.getSetCookie()).toEqual([existing, "x=1"]);
    expect(getSetCookies(headers)).toMatchObject([{ name: "data", value: "a,b=c" }, { name: "x" }]);
  });

  test("Path が違えば別の Cookie として両方残す", () => {
    const headers = new Headers();
    setCookie(headers, "a", "1", { path: "/" });
    setCookie(headers, "a", "2", { path: "/app" });
    expect(headers.getSetCookie()).toEqual(["a=1; Path=/", "a=2; Path=/app"]);
  });

  test("deleteCookie は Max-Age=0 の Set-Cookie で既存の同じ Cookie を置き換える", () => {
    const headers = new Headers();
    setCookie(headers, "session", "abc", { path: "/" });
    deleteCookie(headers, "session", { path: "/" });
    expect(headers.getSetCookie()).toEqual(["session=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"]);
  });

  test("immutable な Headers への書き込みは例外", () => {
    const response = new Response(null);
    // fetch の戻り値と同じ guard を再現するため Object.freeze ではなく append を差し替える
    const frozen = new Headers(response.headers);
    frozen.append = () => {
      throw new TypeError("immutable");
    };
    expect(() => {
      setCookie(frozen, "a", "1");
    }).toThrow(TypeError);
  });
});

describe("web / getSetCookies", () => {
  test("getSetCookie() がある Headers から解析する", () => {
    const headers = new Headers();
    headers.append("set-cookie", "a=1; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT");
    headers.append("set-cookie", "b=2; HttpOnly");
    expect(getSetCookies(headers)).toMatchObject([
      { name: "a", value: "1", path: "/", expires: new Date(0) },
      { name: "b", value: "2", httpOnly: true },
    ]);
  });

  test("getSetCookie() が無い環境では結合された文字列を分割する", () => {
    const legacy = {
      get: (name: string) => (name === "set-cookie" ? "a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT, b=2" : null),
    } as unknown as Headers;
    expect(getSetCookies(legacy).map((cookie) => cookie.name)).toEqual(["a", "b"]);
  });

  test("Set-Cookie が無ければ空配列", () => {
    expect(getSetCookies(new Headers())).toEqual([]);
  });

  test("getSetCookie() が無く set-cookie も無い環境では空配列", () => {
    const legacy = { get: () => null } as unknown as Headers;
    expect(getSetCookies(legacy)).toEqual([]);
  });
});
