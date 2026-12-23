import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { authConfig } from "@/auth.config";
import { getDb } from "@/lib/mongo";

class LoginError extends CredentialsSignin {
  code = "invalid_login";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email || "")
          .trim()
          .toLowerCase();
        const password = String(credentials?.password || "");
        if (!email || !password) throw new LoginError();
        const db = await getDb();
        const user = await db.collection("users").findOne({ email });
        if (!user?.passwordHash) throw new LoginError();
        const ok = await bcrypt.compare(password, String(user.passwordHash));
        if (!ok) throw new LoginError();
        return {
          id: String(user._id),
          email: String(user.email),
          name: String(user.name || email),
          isAdmin: !!user.isAdmin,
        };
      },
    }),
  ],
});
