import type { NextAuthConfig } from "next-auth";

/** Vercel: AUTH_URL thiếu https:// hoặc còn localhost sẽ làm Auth.js ném Invalid URL. */
function ensureAuthUrl() {
  // Vercel Preview: không dùng AUTH_URL (thường là URL bản chính) — để Auth.js lấy theo host đang mở (trustHost),
  // nếu không, đăng nhập xong sẽ bị chuyển về bản chính và không thấy thay đổi của PR.
  if (process.env.VERCEL_ENV === "preview") {
    delete process.env.AUTH_URL;
    delete process.env.NEXTAUTH_URL;
    return;
  }
  const asOrigin = (value: string) => {
    const raw = value.trim();
    if (!raw) return null;
    const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const u = new URL(withProto);
      if (!u.hostname) return null;
      return u.origin;
    } catch {
      return null;
    }
  };

  let origin = asOrigin(process.env.AUTH_URL || process.env.NEXTAUTH_URL || "");
  if (process.env.VERCEL) {
    const host = origin ? new URL(origin).hostname : "";
    if (!origin || host === "localhost" || host === "127.0.0.1") {
      origin = asOrigin(
        process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "",
      );
    }
  }
  if (origin) {
    process.env.AUTH_URL = origin;
    process.env.NEXTAUTH_URL = origin;
  } else {
    delete process.env.AUTH_URL;
    delete process.env.NEXTAUTH_URL;
  }
}

ensureAuthUrl();

export const authConfig = {
  trustHost: true,
  basePath: "/api/auth",
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  pages: { signIn: "/login" },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      // Đã bỏ "Quick access" (23/12/2026): phiên cũ vào bằng lối này bị huỷ, phải đăng nhập lại bằng tài khoản.
      if (token.quickLogin) return null;
      if (user) {
        token.id = user.id;
        token.isAdmin = !!(user as { isAdmin?: boolean }).isAdmin;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = String(token.id || "");
      session.user.isAdmin = !!token.isAdmin;
      return session;
    },
  },
} satisfies NextAuthConfig;
