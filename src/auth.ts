/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 21:35:32
 * @LastEditTime: 2026-12-03 19:48:02
 * @LastEditors: didan
 */
// src/auth.ts
import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  adapter: PrismaAdapter(prisma),
  providers: [
    GitHub,
    Credentials({
      name: "邮箱登录",
      credentials: {
        email: { label: "邮箱", type: "email" },
        password: { label: "密码", type: "password" },
      },
      async authorize(credentials) {
        const email = (credentials?.email as string)?.toLowerCase();
        const password = credentials?.password as string;
        if (!email || !password) return null;

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user || !user.password) return null;

        const valid = verifyPassword(password, user.password);
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          // @ts-ignore - 自定义 role 字段，随 token 传给前端
          role: user.role,
        };
      },
    }),
  ],
  // Credentials（邮箱密码）登录必须配合 jwt 策略，database 策略下不会生效
  session: { strategy: "jwt" },
  callbacks: {
    // 登录成功时，把 user 的 id 和 role 写入 token
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        // @ts-ignore - 自定义 role 字段
        token.role = user.role;
      }
      return token;
    },
    // 把 token 里的 id 和 role 传给前端 session
    session({ session, token }) {
      if (session.user) {
        // @ts-ignore - 自定义 id 字段
        session.user.id = token.id as string;
        // @ts-ignore - 自定义 role 字段
        session.user.role = token.role;
      }
      return session;
    },
  },
});