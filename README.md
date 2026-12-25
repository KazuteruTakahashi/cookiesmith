# cookiesmith

English | [日本語](./README.ja.md)

Zero-dependency, framework-agnostic cookie utilities for Node.js, Web standard `Request` / `Response` / `Headers`, and browsers.

> Status: pre-release (0.x). The API may change before 1.0.

- **Zero runtime dependencies.** Pure string handling plus thin adapters.
- **One API, every runtime.** Node `http`, fetch-style `Request` / `Response`, `document.cookie`, and a `universal` entry that picks the right one from the context you pass.
- **RFC 6265 validation built in.** Cookie names must be tokens, values are checked after encoding, `SameSite=None` and `Partitioned` require `Secure`, and the `__Secure-` / `__Host-` prefix rules are enforced.
- **`Set-Cookie` aware.** Parse `Set-Cookie` headers, split comma-joined headers without breaking `Expires` dates, and replace a cookie that was already queued on the response instead of sending it twice.
- **Typed and tree-shakable.** ESM and CommonJS builds, bundled `.d.ts`, `sideEffects: false`, and subpath exports so you only ship what you import.

## Install

```bash
npm install cookiesmith
```

Requires Node.js 22 or later on the server. Browser builds target ES2022.

## Entry points

| Import                  | Runs on                                                          | What it gives you                                                                                                  |
| ----------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `cookiesmith`           | anywhere                                                         | `parse`, `serialize`, `serializeDeletion`, `parseSetCookie`, `parseSetCookies`, `splitSetCookieHeader`, validators |
| `cookiesmith/web`       | anywhere with `Headers` (Node 22+, Deno, Bun, Workers, browsers) | read cookies from `Request` / `Headers`, append `Set-Cookie` to `Response` / `Headers`                             |
| `cookiesmith/node`      | Node.js                                                          | read from `http.IncomingMessage`, write to `http.ServerResponse`                                                   |
| `cookiesmith/browser`   | browsers                                                         | read / write `document.cookie`                                                                                     |
| `cookiesmith/universal` | anywhere                                                         | one API that dispatches to `web`, `node`, or `browser` based on the context you pass                               |

## Quick start

### Node.js `http`

```ts
import { createServer } from "node:http";
import { deleteCookie, getCookie, setCookie } from "cookiesmith/node";

createServer((req, res) => {
  const session = getCookie(req, "session");

  setCookie(res, "session", "abc123", {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24,
  });

  // Pass the same path / domain you used when setting the cookie
  deleteCookie(res, "session", { path: "/" });

  res.end(session ?? "guest");
}).listen(3000);
```

### Web standard `Request` / `Response`

```ts
import { getCookies, setCookie } from "cookiesmith/web";

export default {
  fetch(request: Request): Response {
    const { theme = "light" } = getCookies(request);
    const response = new Response(`theme: ${theme}`);
    setCookie(response, "theme", theme, { path: "/", secure: true, sameSite: "lax" });
    return response;
  },
};
```

### Browser

```ts
import { deleteCookie, getCookie, setCookie } from "cookiesmith/browser";

setCookie("theme", "dark", { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
getCookie("theme"); // "dark"
deleteCookie("theme", { path: "/" });
```

`httpOnly: true` throws in the browser because `document.cookie` silently ignores such writes.

### Universal (SSR + browser from the same code)

```ts
import { deleteCookie, getCookie, type CookieContextInput } from "cookiesmith/universal";

// Works in Next.js getServerSideProps ({ req, res }), Express ({ req, res }), Koa (ctx),
// fetch handlers ({ req: Request, res: Response }), and in the browser (no ctx).
export const isLoggedIn = (ctx?: CookieContextInput) => getCookie(ctx, "session") !== undefined;

export const clearSession = (ctx?: CookieContextInput) => {
  deleteCookie(ctx, "session", { path: "/" });
};
```

Resolution order for reads: `ctx.req` (or `ctx` itself when it is a Node `IncomingMessage`, a `Request`, or a `Headers`) → `document.cookie` when neither a request nor a response was passed and the code runs in a browser → empty object. When a request is passed, `document.cookie` is never read, even if the request has no cookies. Writes go to `ctx.res` when it is a Node `ServerResponse` or a Web `Response` / `Headers`, and to `document.cookie` only when neither a request nor a response was passed and the code runs in a browser. `setCookie` / `deleteCookie` return `false` when there was nowhere to write, or when a Node response had already sent its headers and `onHeadersSent` is `"warn"` or `"ignore"`.

## Core API

```ts
import {
  parse,
  serialize,
  serializeDeletion,
  parseSetCookie,
  parseSetCookies,
  splitSetCookieHeader,
  isSameCookie,
} from "cookiesmith";

parse("a=1; b=%E3%81%82"); // { a: "1", b: "あ" }
parse("dup=1; dup=2", { duplicates: "last" }); // { dup: "2" }

serialize("session", "abc 123", { path: "/", httpOnly: true, secure: true, sameSite: "lax" });
// "session=abc%20123; Path=/; HttpOnly; Secure; SameSite=Lax"

serializeDeletion("session", { path: "/" });
// "session=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"

parseSetCookie("session=abc; Path=/; HttpOnly; SameSite=Lax");
// { name: "session", value: "abc", path: "/", httpOnly: true, secure: false, partitioned: false, sameSite: "lax" }

splitSetCookieHeader("a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT, b=2");
// ["a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT", "b=2"]
```

### `parse(header, options?)`

Turns a `Cookie` request header into a plain object.

- Values are decoded once with `decodeURIComponent`; if decoding fails the raw value is kept. Pass `decode` to change this.
- Duplicate names keep the first value by default (`duplicates: "first"`), matching the `cookie` package and browsers.
- Values are typed as `string | undefined`, so TypeScript makes you handle a missing cookie.
- The returned object has a `null` prototype, so names such as `__proto__` or `constructor` are safe.

### `serialize(name, value, options?)`

Builds a `Set-Cookie` header value. Attributes are emitted in the order Max-Age, Domain, Path, Expires, HttpOnly, Secure, Partitioned, Priority, SameSite.

| Option        | Type                          | Notes                                                           |
| ------------- | ----------------------------- | --------------------------------------------------------------- |
| `domain`      | `string`                      | Host name only (no scheme or port); omit for a host-only cookie |
| `path`        | `string`                      | Must start with `/`                                             |
| `expires`     | `Date`                        | Must be a valid date                                            |
| `maxAge`      | `number`                      | Safe integer seconds; `0` or negative expires immediately       |
| `secure`      | `boolean`                     |                                                                 |
| `httpOnly`    | `boolean`                     |                                                                 |
| `sameSite`    | `"lax" \| "strict" \| "none"` | Case-insensitive; `none` requires `secure: true`                |
| `priority`    | `"low" \| "medium" \| "high"` | Chromium `Priority` attribute                                   |
| `partitioned` | `boolean`                     | CHIPS; requires `secure: true`                                  |
| `encode`      | `(value: string) => string`   | Defaults to `encodeURIComponent`; the result is still validated |

Every violation throws a `TypeError`:

- name is not an RFC 6265 token (no whitespace, control characters, or separators such as `;` `,` `=` `"`)
- encoded value contains characters outside `cookie-octet` (whitespace, `"`, `,`, `;`, `\`, control characters)
- name and encoded value together exceed 4096 bytes, the size browsers accept
- `domain` is not a host name, or `path` does not start with `/` or contains control characters or `;`
- the value cannot be encoded (for example, a lone surrogate)
- `expires` is an invalid `Date`, or `maxAge` is not a safe integer
- `sameSite` or `priority` is not one of the values above
- `sameSite: "none"` or `partitioned: true` without `secure: true`
- `__Secure-` prefix without `secure`, or `__Host-` prefix without `secure` + `path: "/"` + no `domain` (prefixes are matched case-insensitively, as browsers do)

### `serializeDeletion(name, options?)`

Returns a `Set-Cookie` value that removes the cookie: empty value, `Max-Age=0`, and `Expires` in 1970. Browsers match cookies by name, domain, and path, so pass the same `domain` / `path` you used when setting it.

### `parseSetCookie(header, options?)`, `parseSetCookies(headers, options?)`, `splitSetCookieHeader(combined)`

Parse one or many `Set-Cookie` headers into `{ name, value, domain?, path?, expires?, maxAge?, secure, httpOnly, sameSite?, priority?, partitioned }`. Values are **not** decoded by default so proxies can forward them unchanged; pass `decode` to change that. `splitSetCookieHeader` handles the comma-joined form returned by legacy `headers.get("set-cookie")` without splitting inside `Expires` dates. `parseSetCookies` splits a string this way, but treats each array element (such as the result of `headers.getSetCookie()`) as exactly one cookie.

### `isSameCookie(a, b)`

`true` when two cookies share the same name, domain (case-insensitive, leading dot ignored), and path, and agree on `Partitioned` (browsers store partitioned and unpartitioned cookies separately). This is the rule the adapters use to replace an already-queued `Set-Cookie` instead of appending a duplicate.

## Adapter notes

- **Replacing queued cookies.** `setCookie` / `deleteCookie` in `web` and `node` read the `Set-Cookie` headers already on the response and drop any that `isSameCookie` considers the same before appending, so the last write wins.
- **Node `headersSent`.** `cookiesmith/node` throws when headers were already sent. Pass `onHeadersSent: "warn"` or `"ignore"` to change that. The message contains the cookie name but never its value.
- **Immutable `Headers`.** Writing to the headers of a `Response` returned by `fetch()` throws, as the platform forbids it. Create a new `Response` instead.
- **Browsers hide `Set-Cookie`.** `getSetCookies()` on a `Response` from a browser `fetch()` is always empty because the browser strips that header.
- **`CookieStore`.** `isCookieStoreSupported()` tells you whether the async `CookieStore` API exists; this library does not wrap it.

## Comparison

| Library            | Dependencies | Node `http`  | `Request` / `Response` | `document.cookie` | `Set-Cookie` parsing     | Replace queued cookie |
| ------------------ | ------------ | ------------ | ---------------------- | ----------------- | ------------------------ | --------------------- |
| cookiesmith        | 0            | yes          | yes                    | yes               | yes                      | yes                   |
| `cookie`           | 0            | strings only | strings only           | strings only      | one header, no splitting | no                    |
| `nookies`          | 2            | yes          | no                     | yes               | via set-cookie-parser    | yes                   |
| `cookies-next`     | 1            | Next.js only | Next.js only           | yes               | no                       | no                    |
| `universal-cookie` | 1            | read only    | no                     | yes               | no                       | no                    |

## 日本語ドキュメント

日本語版は [README.ja.md](./README.ja.md) を参照してください。

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[Apache-2.0](./LICENSE)
