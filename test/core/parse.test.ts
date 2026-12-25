import { describe, expect, test } from "vitest";
import { defaultDecode, parse } from "../../src/index.js";

describe("parse", () => {
  test("複数の Cookie をオブジェクトにする", () => {
    expect(parse("a=1; b=2;c=3")).toEqual({ a: "1", b: "2", c: "3" });
  });

  test("空文字・null・undefined は空オブジェクトを返す", () => {
    expect(parse("")).toEqual({});
    expect(parse(null)).toEqual({});
    expect(parse(undefined)).toEqual({});
  });

  test("値の前後の空白は取り除く", () => {
    expect(parse("  a =  1  ;b= 2 ")).toEqual({ a: "1", b: "2" });
  });

  test("パーセントエンコードは 1 回だけ戻す", () => {
    expect(parse("attr=%2541%3A%3Aexample")).toEqual({ attr: "%41::example" });
    expect(parse("v=%E3%81%82")).toEqual({ v: "あ" });
  });

  test("壊れたパーセントエンコードは生の値を返す", () => {
    expect(parse("broken=%E0%A4%A")).toEqual({ broken: "%E0%A4%A" });
  });

  test("二重引用符で囲まれた値は引用符を外す", () => {
    expect(parse('quoted="hello world"')).toEqual({ quoted: "hello world" });
    expect(parse('half="open')).toEqual({ half: '"open' });
  });

  test("値に = を含んでいても最初の = で区切る", () => {
    expect(parse("token=abc=def==")).toEqual({ token: "abc=def==" });
  });

  test("値が空でも名前は残す", () => {
    expect(parse("empty=; a=1")).toEqual({ empty: "", a: "1" });
  });

  test("= の無い断片と名前が空の断片は無視する", () => {
    expect(parse("novalue; =orphan; ok=1")).toEqual({ ok: "1" });
  });

  test("同じ名前が複数あるときは既定で最初の値を採用する", () => {
    expect(parse("dup=first; dup=second")).toEqual({ dup: "first" });
  });

  test("duplicates: last で最後の値を採用する", () => {
    expect(parse("dup=first; dup=second", { duplicates: "last" })).toEqual({ dup: "second" });
  });

  test("decode を差し替えられる", () => {
    expect(parse("v=abc", { decode: (value) => value.toUpperCase() })).toEqual({ v: "ABC" });
  });

  test("戻り値は prototype を持たないので __proto__ や constructor を名前に使える", () => {
    const result = parse("__proto__=polluted; constructor=x");
    expect(Object.getPrototypeOf(result)).toBeNull();
    expect(Object.entries(result)).toEqual([
      ["__proto__", "polluted"],
      ["constructor", "x"],
    ]);
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });
});

describe("defaultDecode", () => {
  test("% を含まない値はそのまま返す", () => {
    expect(defaultDecode("plain")).toBe("plain");
  });

  test("デコードに失敗したら元の値を返す", () => {
    expect(defaultDecode("%")).toBe("%");
  });
});
