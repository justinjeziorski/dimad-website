import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(req: NextRequest) {
  const url = req.nextUrl.clone();
  if (url.pathname === "/") {
    url.pathname = "/index.html";
    return NextResponse.rewrite(url);
  }
  if (url.pathname === "/signup") {
    url.pathname = "/login.html";
    return NextResponse.rewrite(url);
  }
  if (url.pathname === "/dashboard" || url.pathname === "/dashboard/") {
    url.pathname = "/dashboard/index.html";
    return NextResponse.rewrite(url);
  }
  if (url.pathname === "/dashboard/finances" || url.pathname.startsWith("/dashboard/finances/") || url.pathname === "/dashboard/revenue" || url.pathname.startsWith("/dashboard/revenue/")) {
    const dest = new URL("/dashboard", req.url);
    if (url.pathname.includes("/expenses")) dest.searchParams.set("panel", "expenses");
    dest.hash = "ent-crm";
    return NextResponse.redirect(dest);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/signup", "/dashboard", "/dashboard/", "/dashboard/finances", "/dashboard/finances/:path*", "/dashboard/revenue", "/dashboard/revenue/:path*"]
};
