import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { NodeResponseLike } from "../../src/node/index.js";
import { deleteCookie, getCookie, getCookies, getSetCookies, setCookie } from "../../src/node/index.js";

// 実物の ServerResponse。ネットワークは使わない
const createRealResponse = () => new ServerResponse(new IncomingMessage(new Socket()));

// 最小限のモック。headersSent を自由に切り替えるために使う
const createMockResponse = (headersSent = false) => {
  const store = new Map<string, string | string[]>();
  const res: NodeResponseLike = {
    headersSent,
    getHeader: (name) => store.get(name.toLowerCase()),
    setHeader: (name, value) => store.set(name.toLowerCase(), value),
  };
  return { res, store };
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("node / getCookies・getCookie", () => {
  test("req.headers.cookie を解析する", () => {
    const req = { headers: { cookie: "session=abc; theme=dark" } };
    expect(getCookies(req)).toEqual({ session: "abc", theme: "dark" });
    expect(getCookie(req, "session")).toBe("abc");
  });

  test("cookie ヘッダーが配列でも結合して解析する", () => {
    expect(getCookies({ headers: { cookie: ["a=1", "b=2"] } })).toEqual({ a: "1", b: "2" });
  });

  test("cookie ヘッダーが無ければ空オブジェクト", () => {
    expect(getCookies({ headers: {} })).toEqual({});
  });

  test("実物の IncomingMessage からも読める", () => {
    const req = new IncomingMessage(new Socket());
    req.headers.cookie = "session=abc";
    expect(getCookie(req, "session")).toBe("abc");
  });
});

describe("node / setCookie・deleteCookie", () => {
  test("実物の ServerResponse に Set-Cookie を書き込む", () => {
    const res = createRealResponse();
    setCookie(res, "session", "abc", { path: "/", httpOnly: true });
    expect(res.getHeader("set-cookie")).toEqual(["session=abc; Path=/; HttpOnly"]);
  });

  test("別の Cookie は追記し、同じ名前・Domain・Path は後勝ちで置き換える", () => {
    const res = createRealResponse();
    setCookie(res, "a", "1", { path: "/" });
    setCookie(res, "b", "2", { path: "/" });
    setCookie(res, "a", "3", { path: "/" });
    expect(res.getHeader("set-cookie")).toEqual(["b=2; Path=/", "a=3; Path=/"]);
  });

  test("既存の Set-Cookie が文字列 1 本でも配列に統合する", () => {
    const { res, store } = createMockResponse();
    store.set("set-cookie", "legacy=1; Path=/");
    setCookie(res, "a", "1");
    expect(store.get("set-cookie")).toEqual(["legacy=1; Path=/", "a=1"]);
  });

  test("値にカンマと = を含む既存の Set-Cookie を分割しない", () => {
    const existing = "data=a,b=c; Path=/; HttpOnly; Secure";
    const res = createRealResponse();
    res.setHeader("Set-Cookie", [existing]);
    setCookie(res, "x", "1");
    expect(res.getHeader("set-cookie")).toEqual([existing, "x=1"]);

    const { res: single, store } = createMockResponse();
    store.set("set-cookie", existing);
    setCookie(single, "x", "1");
    expect(store.get("set-cookie")).toEqual([existing, "x=1"]);
  });

  test("CHIPS 移行で、旧 Cookie の削除と Partitioned な Cookie の発行を両方残す", () => {
    const res = createRealResponse();
    deleteCookie(res, "s", { path: "/", secure: true });
    setCookie(res, "s", "v", { path: "/", secure: true, sameSite: "none", partitioned: true });
    expect(res.getHeader("set-cookie")).toEqual([
      "s=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure",
      "s=v; Path=/; Secure; Partitioned; SameSite=None",
    ]);
  });

  test("ヘッダー送信済みの例外と警告に Cookie の値を含めない", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { res } = createMockResponse(true);
    expect(() => {
      setCookie(res, "session", "SECRET");
    }).toThrow(/^(?=.*session)(?!.*SECRET)/);
    setCookie(res, "session", "SECRET", { onHeadersSent: "warn" });
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^(?=.*session)(?!.*SECRET)/));
  });

  test("deleteCookie は Max-Age=0 の Set-Cookie で置き換える", () => {
    const res = createRealResponse();
    setCookie(res, "session", "abc", { path: "/" });
    deleteCookie(res, "session", { path: "/" });
    expect(res.getHeader("set-cookie")).toEqual(["session=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"]);
  });

  test("ヘッダー送信済みなら既定で例外", () => {
    const { res, store } = createMockResponse(true);
    expect(() => {
      setCookie(res, "a", "1");
    }).toThrow(/already been sent/);
    expect(store.has("set-cookie")).toBe(false);
  });

  test("onHeadersSent: warn なら console.warn して書き込まない", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { res, store } = createMockResponse(true);
    setCookie(res, "a", "1", { onHeadersSent: "warn" });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(store.has("set-cookie")).toBe(false);
  });

  test("onHeadersSent: ignore なら黙って何もしない", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { res, store } = createMockResponse(true);
    deleteCookie(res, "a", { onHeadersSent: "ignore" });
    expect(warn).not.toHaveBeenCalled();
    expect(store.has("set-cookie")).toBe(false);
  });

  test("onHeadersSent は Set-Cookie の属性として出力されない", () => {
    const res = createRealResponse();
    setCookie(res, "a", "1", { onHeadersSent: "warn", path: "/" });
    expect(res.getHeader("set-cookie")).toEqual(["a=1; Path=/"]);
  });
});

describe("node / getSetCookies", () => {
  test("レスポンスに設定済みの Set-Cookie を解析する", () => {
    const res = createRealResponse();
    setCookie(res, "a", "1", { path: "/", secure: true });
    setCookie(res, "b", "2");
    expect(getSetCookies(res)).toMatchObject([
      { name: "a", value: "1", path: "/", secure: true },
      { name: "b", value: "2" },
    ]);
  });

  test("値にカンマと = を含む Set-Cookie も 1 件として返す", () => {
    const res = createRealResponse();
    res.setHeader("Set-Cookie", ["data=a,b=c; Path=/"]);
    expect(getSetCookies(res)).toMatchObject([{ name: "data", value: "a,b=c", path: "/" }]);
  });

  test("数値ヘッダーや未設定は空配列", () => {
    const { res, store } = createMockResponse();
    expect(getSetCookies(res)).toEqual([]);
    store.set("set-cookie", 42 as unknown as string);
    expect(getSetCookies(res)).toEqual([]);
  });
});
