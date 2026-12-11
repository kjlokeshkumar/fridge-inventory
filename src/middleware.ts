import { NextRequest, NextResponse } from 'next/server';

const RETIRED_WEB_ROUTES = [
  '/inventory',
  '/upload',
  '/recipes',
  '/shopping-list',
  '/admin',
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    RETIRED_WEB_ROUTES.some(
      (route) => pathname === route || pathname.startsWith(`${route}/`),
    )
  ) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/inventory',
    '/inventory/:path*',
    '/upload',
    '/upload/:path*',
    '/recipes',
    '/recipes/:path*',
    '/shopping-list',
    '/shopping-list/:path*',
    '/admin',
    '/admin/:path*',
  ],
};
