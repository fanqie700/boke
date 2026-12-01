/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 21:35:32
 * @LastEditTime: 2026-11-30 21:35:37
 * @LastEditors: didan
 */
// src/auth.ts
import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/prisma";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  providers: [GitHub],
  session: { strategy: "database" }, // 使用数据库存储登录状态
  callbacks: {
    // 把数据库里的 user 信息（包含 id 和 role）传给前端 session
    session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
        // @ts-ignore - 因为我们加了 role 字段
        session.user.role = user.role; 
      }
      return session;
    },
  },
});