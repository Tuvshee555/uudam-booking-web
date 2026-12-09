import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { resolveShortLink } from "@/lib/shortLink";
import { DEFAULT_LOCALE, LOCALES } from "@/lib/locales";
import { BRAND } from "@/lib/brand";

const STATIC_PREFIXES = ["/_next/", "/favicon", "/images", "/api", "/public"];

/** Admin pages that must stay reachable without a session. */
const PUBLIC_ADMIN_PATHS = ["/admin/log-in"];

/**
 * One middleware for both halves of the app now that the storefront and the
 * admin panel share a deployment: every path gets a locale prefix, and only
 * `/admin/*` is gated on a session cookie.
 *
 * It runs only where it has work (see `config.matcher`). The storefront pages
 * under /mn passed straight through it, so they no longer reach it at all, and
 * /en and /ko are redirected in next.config.mjs before it would run; "/" is rewritten to /mn below.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  const hasLocale = LOCALES.some(
    (locale) => pathname === `/${locale}` || pathname.startsWith(`/${locale}/`),
  );

  // "/" shows the home page itself (status 200), not a redirect: site-ownership
  // checkers (ChatGPT business profile, 2026-12-09) read "/" without following
  // redirects. The page's canonical link still names /mn.
  if (pathname === "/") {
    return NextResponse.rewrite(new URL(`/${DEFAULT_LOCALE}`, request.url));
  }

  if (!hasLocale) {
    // uudamtravel.mn/<alias>: a short link? (no-op unless SHORTLINK_ORIGIN is set)
    const shortLink = await resolveShortLink(request);
    if (shortLink) return shortLink;

    const url = request.nextUrl.clone();
    url.pathname = `/${DEFAULT_LOCALE}${pathname}`;
    return NextResponse.redirect(url, 308);
  }

  const locale = DEFAULT_LOCALE;
  const pathWithoutLocale = pathname.slice(`/${locale}`.length) || "/";

  if (!pathWithoutLocale.startsWith("/admin")) {
    return NextResponse.next();
  }

  // Staff manage both brands from the primary brand's admin (lib/brand.ts).
  if (!BRAND.isPrimary) {
    return NextResponse.redirect(BRAND.adminUrl, 307);
  }

  if (PUBLIC_ADMIN_PATHS.some((path) => pathWithoutLocale.startsWith(path))) {
    return NextResponse.next();
  }

  // The cookie is only a gate for the page shell — every admin API route
  // re-checks the ADMIN role against the database, so a forged cookie buys
  // nothing but a redirect-free empty screen.
  const token = request.cookies.get("token")?.value;

  if (!token) {
    const loginUrl = new URL(`/${locale}/admin/log-in`, request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // The admin panel's session gate.
    "/mn/admin/:path*",
    // Paths without the locale: short links, and old links missing "/mn".
    // Not /mn and its pages, the API, Next's own files or anything with a
    // file extension.
    "/((?!mn(?:/|$)|api|_next|.*\\..*).*)",
  ],
};
