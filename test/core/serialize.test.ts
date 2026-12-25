import { describe, expect, test } from "vitest";
import { serialize, serializeDeletion } from "../../src/index.js";

describe("serialize", () => {
  test("名前と値だけの場合", () => {
    expect(serialize("session", "abc123")).toBe("session=abc123");
  });

  test("値はパーセントエンコードする", () => {
    expect(serialize("k", "a b;c,d")).toBe("k=a%20b%3Bc%2Cd");
    expect(serialize("k", "あ")).toBe("k=%E3%81%82");
  });

  test("空の値を許す", () => {
    expect(serialize("k", "")).toBe("k=");
  });

  test("すべての属性を RFC の慣例どおりの順序で出力する", () => {
    const expires = new Date("2030-01-02T03:04:05Z");
    expect(
      serialize("k", "v", {
        maxAge: 100,
        domain: "example.com",
        path: "/",
        expires,
        httpOnly: true,
        secure: true,
        partitioned: true,
        priority: "high",
        sameSite: "lax",
      })
    ).toBe(
      "k=v; Max-Age=100; Domain=example.com; Path=/; Expires=Wed, 02 Jan 2030 03:04:05 GMT; HttpOnly; Secure; Partitioned; Priority=High; SameSite=Lax"
    );
  });

  test("sameSite と priority は大文字小文字どちらで指定しても先頭大文字で出力する", () => {
    expect(serialize("k", "v", { sameSite: "strict" })).toBe("k=v; SameSite=Strict");
    expect(serialize("k", "v", { sameSite: "Strict" })).toBe("k=v; SameSite=Strict");
    expect(serialize("k", "v", { sameSite: "none", secure: true })).toBe("k=v; Secure; SameSite=None");
    expect(serialize("k", "v", { priority: "LOW" as "low" })).toBe("k=v; Priority=Low");
  });

  test("false や undefined の属性は出力しない", () => {
    expect(
      serialize("k", "v", {
        secure: false,
        httpOnly: false,
        partitioned: false,
        domain: undefined,
        path: undefined,
        maxAge: undefined,
      })
    ).toBe("k=v");
  });

  test("空文字の domain / path は出力しない", () => {
    expect(serialize("k", "v", { domain: "", path: "" })).toBe("k=v");
  });

  test("Max-Age は 0 や負数も出力する", () => {
    expect(serialize("k", "v", { maxAge: 0 })).toBe("k=v; Max-Age=0");
    expect(serialize("k", "v", { maxAge: -1 })).toBe("k=v; Max-Age=-1");
  });

  test("encode を差し替えられる", () => {
    expect(serialize("k", "raw:value", { encode: (value) => value })).toBe("k=raw:value");
  });

  test("encode を差し替えても cookie-octet 以外の文字は拒否する", () => {
    expect(() => serialize("k", "a;b", { encode: (value) => value })).toThrow(TypeError);
    expect(() => serialize("k", "a b", { encode: (value) => value })).toThrow(TypeError);
    expect(() => serialize("k", 'a"b', { encode: (value) => value })).toThrow(TypeError);
    expect(() => serialize("k", "a\r\nb", { encode: (value) => value })).toThrow(TypeError);
  });

  test("名前に token 以外の文字が含まれる場合は例外", () => {
    expect(() => serialize("", "v")).toThrow(TypeError);
    expect(() => serialize("a b", "v")).toThrow(TypeError);
    expect(() => serialize("a=b", "v")).toThrow(TypeError);
    expect(() => serialize("a;b", "v")).toThrow(TypeError);
    expect(() => serialize("a\r\nSet-Cookie: evil=1", "v")).toThrow(TypeError);
    expect(() => serialize("a,b", "v")).toThrow(TypeError);
    expect(() => serialize("あ", "v")).toThrow(TypeError);
  });

  test("domain / path に制御文字やセミコロンが含まれる場合は例外", () => {
    expect(() => serialize("k", "v", { domain: "evil.example\r\nX: 1" })).toThrow(TypeError);
    expect(() => serialize("k", "v", { path: "/;HttpOnly" })).toThrow(TypeError);
  });

  test("domain はホスト名だけを受け付ける", () => {
    for (const domain of [
      "https://example.com",
      "example.com:3000",
      "example.com/",
      "a b.com",
      "a..b",
      "-a.com",
      ".",
    ]) {
      expect(() => serialize("k", "v", { domain })).toThrow(/Domain/);
    }
    for (const domain of ["example.com", ".example.com", "localhost", "127.0.0.1", "my_app.xn--eckwd4c7c.jp"]) {
      expect(serialize("k", "v", { domain })).toBe(`k=v; Domain=${domain}`);
    }
  });

  test("path が / で始まらない場合は例外", () => {
    expect(() => serialize("k", "v", { path: "app" })).toThrow(/Path/);
  });

  test("名前とエンコード後の値の合計が 4096 バイトを超える場合は例外", () => {
    expect(serialize("k", "x".repeat(4095))).toHaveLength(4097);
    expect(() => serialize("k", "x".repeat(4096))).toThrow(/4096/);
    // 「あ」はエンコードすると 9 バイトになる
    expect(() => serialize("k", "あ".repeat(456))).toThrow(TypeError);
  });

  test("expires が Invalid Date の場合は例外", () => {
    expect(() => serialize("k", "v", { expires: new Date(Number.NaN) })).toThrow(TypeError);
  });

  test("maxAge が整数でない場合は例外", () => {
    expect(() => serialize("k", "v", { maxAge: 1.5 })).toThrow(TypeError);
    expect(() => serialize("k", "v", { maxAge: Number.NaN })).toThrow(TypeError);
    expect(() => serialize("k", "v", { maxAge: Number.POSITIVE_INFINITY })).toThrow(TypeError);
  });

  test("maxAge が安全な整数の範囲を超える場合は例外（指数表記で出力しない）", () => {
    expect(() => serialize("k", "v", { maxAge: 1e21 })).toThrow(TypeError);
  });

  test("sameSite / priority に定義外の値を渡すと例外（属性を注入できない）", () => {
    expect(() => serialize("k", "v", { sameSite: "lax; domain=evil.example" as "lax" })).toThrow(TypeError);
    expect(() => serialize("k", "v", { sameSite: true as unknown as "lax" })).toThrow(/sameSite/);
    expect(() => serialize("k", "v", { priority: "high; HttpOnly" as "high" })).toThrow(TypeError);
    expect(() => serialize("k", "v", { priority: "urgent" as "high" })).toThrow(/priority/);
  });

  test("エンコードできない値は URIError ではなく TypeError", () => {
    expect(() => serialize("k", "\ud800")).toThrow(TypeError);
  });

  test("encode が投げた URIError 以外の例外はそのまま伝わる", () => {
    const encode = () => {
      throw new RangeError("custom");
    };
    expect(() => serialize("k", "v", { encode })).toThrow(RangeError);
  });

  test("値が不正なときの例外メッセージに値を含めない", () => {
    expect(() => serialize("k", "SECRET TOKEN", { encode: (value) => value })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("SECRET") as string })
    );
  });

  test("SameSite=None は secure が必須", () => {
    expect(() => serialize("k", "v", { sameSite: "none" })).toThrow(TypeError);
    expect(() => serialize("k", "v", { sameSite: "None", secure: false })).toThrow(TypeError);
  });

  test("Partitioned は secure が必須", () => {
    expect(() => serialize("k", "v", { partitioned: true })).toThrow(TypeError);
  });

  test("__Secure- プレフィックスは secure が必須", () => {
    expect(() => serialize("__Secure-k", "v")).toThrow(TypeError);
    expect(serialize("__Secure-k", "v", { secure: true })).toBe("__Secure-k=v; Secure");
  });

  test("__Host- プレフィックスは secure と path=/ が必須で domain は不可", () => {
    expect(() => serialize("__Host-k", "v", { path: "/" })).toThrow(TypeError);
    expect(() => serialize("__Host-k", "v", { secure: true })).toThrow(TypeError);
    expect(() => serialize("__Host-k", "v", { secure: true, path: "/app" })).toThrow(TypeError);
    expect(() => serialize("__Host-k", "v", { secure: true, path: "/", domain: "example.com" })).toThrow(TypeError);
    expect(serialize("__Host-k", "v", { secure: true, path: "/" })).toBe("__Host-k=v; Path=/; Secure");
  });
});

describe("プレフィックスの大文字小文字", () => {
  test("ブラウザと同じく区別せずに検証する", () => {
    expect(() => serialize("__host-k", "v")).toThrow(TypeError);
    expect(() => serialize("__SECURE-k", "v")).toThrow(TypeError);
    expect(serialize("__host-k", "v", { secure: true, path: "/" })).toBe("__host-k=v; Path=/; Secure");
  });
});

describe("serializeDeletion", () => {
  test("値を空にして Max-Age=0 と過去の Expires を付ける", () => {
    expect(serializeDeletion("session", { path: "/" })).toBe(
      "session=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"
    );
  });

  test("domain / secure / sameSite を引き継ぐ", () => {
    expect(serializeDeletion("session", { domain: ".example.com", path: "/", secure: true, sameSite: "none" })).toBe(
      "session=; Max-Age=0; Domain=.example.com; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure; SameSite=None"
    );
  });

  test("__Host- プレフィックスの規則は削除時も適用する", () => {
    expect(() => serializeDeletion("__Host-k")).toThrow(TypeError);
    expect(serializeDeletion("__Host-k", { secure: true, path: "/" })).toBe(
      "__Host-k=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure"
    );
  });
});
