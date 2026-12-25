import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { describe, expect, test } from "vitest";
import { deleteCookie, getCookie, getCookies, setCookie } from "../../src/universal/index.js";

// Node 環境（document 無し）での振り分けを確認する

const createNodeContext = (cookie?: string) => {
  const req = new IncomingMessage(new Socket());
  if (cookie !== undefined) {
    req.headers.cookie = cookie;
  }
  const res = new ServerResponse(req);
  return { req, res };
};

describe("universal / getCookies (Node)", () => {
  test("getServerSideProps 形式の ctx から req.headers.cookie を読む", () => {
    const ctx = createNodeContext("session=abc; theme=dark");
    expect(getCookies(ctx)).toEqual({ session: "abc", theme: "dark" });
    expect(getCookie(ctx, "session")).toBe("abc");
  });

  test("headers だけを持つ最小限の req でも読める", () => {
    expect(getCookies({ req: { headers: { cookie: "a=1" } } })).toEqual({ a: "1" });
  });

  test("Web の Request / Headers も渡せる", () => {
    const request = new Request("https://example.com/", { headers: { cookie: "a=1" } });
    expect(getCookies(request)).toEqual({ a: "1" });
    expect(getCookies({ req: request })).toEqual({ a: "1" });
    expect(getCookies(new Headers({ cookie: "b=2" }))).toEqual({ b: "2" });
  });

  test("Node の req を直接渡しても読める", () => {
    const { req } = createNodeContext("a=1");
    expect(getCookies(req)).toEqual({ a: "1" });
    expect(getCookie({ headers: { cookie: "a=1" } }, "a")).toBe("1");
  });

  test("Headers / Request に Cookie が無ければ空オブジェクト", () => {
    expect(getCookies(new Headers())).toEqual({});
    expect(getCookies({ req: new Request("https://example.com/") })).toEqual({});
  });

  test("req が Node でも Web でもない形なら空オブジェクト", () => {
    expect(getCookies({ req: "nonsense" as never })).toEqual({});
    expect(getCookies({ req: { headers: null } as never })).toEqual({});
  });

  test("Cookie ヘッダーが無く document も無ければ空オブジェクト", () => {
    expect(getCookies(createNodeContext())).toEqual({});
    expect(getCookies(null)).toEqual({});
    expect(getCookies()).toEqual({});
    expect(getCookies({})).toEqual({});
  });
});

describe("universal / setCookie・deleteCookie (Node)", () => {
  test("ctx.res が ServerResponse なら Set-Cookie ヘッダーに書く", () => {
    const ctx = createNodeContext();
    expect(setCookie(ctx, "session", "abc", { path: "/", httpOnly: true })).toBe(true);
    expect(ctx.res.getHeader("set-cookie")).toEqual(["session=abc; Path=/; HttpOnly"]);
  });

  test("ctx.res が Web の Response / Headers なら Set-Cookie を追記する", () => {
    const response = new Response(null);
    expect(setCookie({ res: response }, "a", "1")).toBe(true);
    expect(response.headers.getSetCookie()).toEqual(["a=1"]);

    const headers = new Headers();
    expect(deleteCookie({ res: headers }, "a", { path: "/" })).toBe(true);
    expect(headers.getSetCookie()).toEqual(["a=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"]);
  });

  test("deleteCookie は ServerResponse に Max-Age=0 を書く", () => {
    const ctx = createNodeContext();
    deleteCookie(ctx, "session", { path: "/" });
    expect(ctx.res.getHeader("set-cookie")).toEqual([
      "session=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    ]);
  });

  test("onHeadersSent は Node 側に渡り、Web 側には渡らない", () => {
    const headers = new Headers();
    setCookie({ res: headers }, "a", "1", { onHeadersSent: "ignore" });
    expect(headers.getSetCookie()).toEqual(["a=1"]);
  });

  test("ヘッダー送信済みで書き込めなければ false を返す", () => {
    const res = { headersSent: true, getHeader: () => undefined, setHeader: () => undefined };
    expect(setCookie({ res }, "a", "1", { onHeadersSent: "ignore" })).toBe(false);
    expect(deleteCookie({ res }, "a", { onHeadersSent: "ignore" })).toBe(false);
  });

  test("get / append / headers も持つ Koa 形式の ctx で読み書きできる", () => {
    const { req, res } = createNodeContext("a=1");
    const ctx = { req, res, headers: req.headers, get: () => "", append: () => undefined };
    expect(getCookies(ctx)).toEqual({ a: "1" });
    expect(setCookie(ctx, "b", "2")).toBe(true);
    expect(res.getHeader("set-cookie")).toEqual(["b=2"]);
  });

  test("リクエストを直接渡したときは書き込まずに false を返す", () => {
    const { req, res } = createNodeContext();
    // Express の req は res への参照を持つ
    expect(setCookie(Object.assign(req, { res }), "a", "1")).toBe(false);
    expect(res.getHeader("set-cookie")).toBeUndefined();
    expect(setCookie(new Headers(), "a", "1")).toBe(false);
  });

  test("書き込み先が無ければ false を返す", () => {
    expect(setCookie(null, "a", "1")).toBe(false);
    expect(setCookie({}, "a", "1")).toBe(false);
    expect(deleteCookie(undefined, "a")).toBe(false);
  });
});
