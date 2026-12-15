import { NextResponse } from "next/server";

export function proxy(request) {
  return NextResponse.rewrite(new URL(`/en${request.nextUrl.pathname}`, request.url));
}

export const config = { matcher: ["/((?!_next|.*\\.).*)"] };
