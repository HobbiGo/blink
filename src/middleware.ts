
import NextAuth from "next-auth";
import authConfig from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

export default auth((request) => {
  const isLoggedIn = !!request.auth;
  const pathname = request.nextUrl.pathname;

  const protectedRoutes = [
    "/dashboard",
    "/company",
    "/business-feed",
    "/v-chat",
    "/v-meet",
    "/v-hub",
    "/v-circle",
    "/v-market",
  ];

  const isProtectedRoute = protectedRoutes.some(
    (route) =>
      pathname === route || pathname.startsWith(`${route}/`)
  );

  if (isProtectedRoute && !isLoggedIn) {
    const loginUrl = new URL("/login", request.nextUrl.origin);
    loginUrl.searchParams.set("callbackUrl", pathname);

    return Response.redirect(loginUrl);
  }

  if (
    isLoggedIn &&
    (pathname === "/login" || pathname === "/register")
  ) {
    return Response.redirect(
      new URL("/", request.nextUrl.origin)
    );
  }

  return;
});

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
};
