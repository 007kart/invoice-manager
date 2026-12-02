import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession } from "./server/session";

const PROTECTED = ["/dashboard", "/invoices", "/expenses", "/customers", "/team", "/settings"];
const AUTH_PAGES = ["/login", "/register"];

// Optimistic check only: pages, actions and route handlers still verify the session against the database
// and scope every query to the user's company.
export default async function proxy(req) {
  const path = req.nextUrl.pathname;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
  if (isProtected && !session) {
    const url = new URL("/login", req.nextUrl);
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  if (AUTH_PAGES.includes(path) && session) {
    return NextResponse.redirect(new URL("/dashboard", req.nextUrl));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
