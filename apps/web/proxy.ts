import { NextResponse, type NextRequest } from 'next/server';

export const SESSION_COOKIE = 'episode_session';
const GUARDED_PREFIXES = ['/admin', '/platform', '/client'];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const guarded = GUARDED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (!guarded || request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.next();
  }
  const loginUrl = new URL('/login', request.url);
  loginUrl.searchParams.set('next', pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ['/admin/:path*', '/platform/:path*', '/client/:path*'],
};
