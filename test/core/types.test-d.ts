import { describe, expectTypeOf, test } from "vitest";
import type { CookieOptions, CookieRecord, DeletionOptions, ParsedSetCookie } from "../../src/index.js";
import { parse, parseSetCookie, serialize } from "../../src/index.js";
import type { CookieContextInput } from "../../src/universal/index.js";
import { getCookies as getUniversalCookies, setCookie as setUniversalCookie } from "../../src/universal/index.js";

describe("型定義", () => {
  test("parse は名前と値の Record を返す", () => {
    expectTypeOf(parse("a=1")).toEqualTypeOf<CookieRecord>();
    expectTypeOf(parse("a=1")["a"]).toEqualTypeOf<string | undefined>();
    // 利用側の noUncheckedIndexedAccess に頼らず、存在しない Cookie を型で表す
    expectTypeOf<CookieRecord[string]>().toEqualTypeOf<string | undefined>();
  });

  test("serialize は string を返し、CookieOptions の各属性に undefined を明示的に渡せる", () => {
    expectTypeOf(serialize("a", "1")).toEqualTypeOf<string>();
    const options: CookieOptions = {
      domain: undefined,
      path: "/",
      expires: undefined,
      maxAge: undefined,
      secure: true,
      sameSite: "Lax",
    };
    expectTypeOf(options).toExtend<CookieOptions>();
  });

  test("DeletionOptions には expires / maxAge / encode を渡せない", () => {
    expectTypeOf<DeletionOptions>().not.toHaveProperty("expires");
    expectTypeOf<DeletionOptions>().not.toHaveProperty("maxAge");
    expectTypeOf<DeletionOptions>().not.toHaveProperty("encode");
    expectTypeOf<DeletionOptions>().toHaveProperty("path");
  });

  test("parseSetCookie の sameSite / priority は小文字の union", () => {
    expectTypeOf(parseSetCookie("a=1").sameSite).toEqualTypeOf<"lax" | "strict" | "none" | undefined>();
    expectTypeOf(parseSetCookie("a=1").priority).toEqualTypeOf<"low" | "medium" | "high" | undefined>();
    expectTypeOf<ParsedSetCookie["secure"]>().toEqualTypeOf<boolean>();
  });

  test("universal の ctx は Node の req/res、Web の Request/Headers、null を受け付ける", () => {
    expectTypeOf<{ req: { headers: { cookie?: string } } }>().toExtend<CookieContextInput>();
    expectTypeOf<Request>().toExtend<CookieContextInput>();
    expectTypeOf<Headers>().toExtend<CookieContextInput>();
    expectTypeOf<null>().toExtend<CookieContextInput>();
    expectTypeOf(getUniversalCookies()).toEqualTypeOf<CookieRecord>();
    expectTypeOf(setUniversalCookie(null, "a", "1")).toEqualTypeOf<boolean>();
  });
});
