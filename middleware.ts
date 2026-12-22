import { NextRequest, NextResponse } from "next/server";

const accessCookie = "luviaos_access_token";
const refreshCookie = "luviaos_refresh_token";

function tokenExpiresSoon(token: string) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000) + 90;
  } catch { return true; }
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/login" || pathname.startsWith("/_next") || pathname === "/api/health") return NextResponse.next();

  const access = request.cookies.get(accessCookie)?.value;
  const refresh = request.cookies.get(refreshCookie)?.value;
  if (access && !tokenExpiresSoon(access)) return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (refresh && url && key) {
    try {
      const response = await fetch(`${url.replace(/\/$/, "")}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST", headers: { apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refresh }), cache: "no-store",
      });
      if (response.ok) {
        const session = await response.json();
        const next = NextResponse.next();
        const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
        next.cookies.set(accessCookie, session.access_token, { ...options, maxAge: session.expires_in ?? 3600 });
        next.cookies.set(refreshCookie, session.refresh_token, { ...options, maxAge: 60 * 60 * 24 * 30 });
        return next;
      }
    } catch { /* Fall through to login. */ }
  }

  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.png).*)"],
};
