import { beforeEach, describe, expect, test } from "vitest";
import { deleteCookie, getCookie, getCookies, setCookie } from "../../src/universal/index.js";

// jsdom 環境（document あり）での振り分けを確認する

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

describe("universal / ブラウザでの読み取り", () => {
  test("ctx が無ければ document.cookie を読む", () => {
    document.cookie = "session=browser";
    expect(getCookies()).toEqual({ session: "browser" });
    expect(getCookie(undefined, "session")).toBe("browser");
    expect(getCookie(null, "session")).toBe("browser");
  });

  test("ctx にヘッダーがあればそれを優先する", () => {
    document.cookie = "session=browser";
    expect(getCookies({ req: { headers: { cookie: "session=server" } } })).toEqual({ session: "server" });
  });

  test("リクエストが渡されていれば、Cookie が無くても document.cookie は読まない", () => {
    document.cookie = "session=other-user";
    expect(getCookies({ req: { headers: {} } })).toEqual({});
    expect(getCookies({ req: { headers: { cookie: "" } } })).toEqual({});
    expect(getCookies(new Headers())).toEqual({});
    expect(getCookies({ headers: {} })).toEqual({});
  });

  test("ctx に req が無ければ document.cookie を読む", () => {
    document.cookie = "session=browser";
    expect(getCookies({})).toEqual({ session: "browser" });
    expect(getCookies({ req: undefined })).toEqual({ session: "browser" });
  });
});

describe("universal / ブラウザでの書き込み", () => {
  test("ctx が null なら document.cookie に書く", () => {
    expect(setCookie(null, "session", "abc", { path: "/", sameSite: "lax" })).toBe(true);
    expect(document.cookie).toContain("session=abc");
  });

  test("deleteCookie で document.cookie から消える", () => {
    setCookie(null, "session", "abc", { path: "/" });
    expect(deleteCookie(null, "session", { path: "/" })).toBe(true);
    expect(document.cookie).not.toContain("session");
  });

  test("ctx.res があればそこにだけ書き、document.cookie には書かない", () => {
    document.cookie = "keep=1; Path=/";
    const res = new Headers();
    expect(setCookie({ res }, "session", "user-a", { path: "/", httpOnly: true })).toBe(true);
    expect(deleteCookie({ res }, "keep", { path: "/" })).toBe(true);
    expect(res.getSetCookie()).toHaveLength(2);
    expect(document.cookie).toBe("keep=1");
  });

  test("リクエストだけが渡されたときは document.cookie を読み書きしない", () => {
    document.cookie = "keep=1; Path=/";
    const req = { headers: {} };
    expect(setCookie({ req }, "a", "1")).toBe(false);
    expect(deleteCookie(req, "keep", { path: "/" })).toBe(false);
    expect(getCookies({ res: new Headers() })).toEqual({});
    expect(document.cookie).toBe("keep=1");
  });

  test("httpOnly はブラウザでは例外", () => {
    expect(() => setCookie(null, "a", "1", { httpOnly: true })).toThrow(TypeError);
  });
});
