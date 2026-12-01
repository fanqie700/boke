/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 21:36:56
 * @LastEditTime: 2026-11-30 21:37:02
 * @LastEditors: didan
 */
// src/components/UserMenu.tsx
"use client";

import { useSession, signIn, signOut } from "next-auth/react";
import Link from "next/link";

export function UserMenu() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return <div className="text-sm text-gray-400">加载中...</div>;
  }

  if (session?.user) {
    return (
      <div className="flex items-center gap-3">
        {session.user.image && (
          <img
            src={session.user.image}
            alt="avatar"
            className="w-8 h-8 rounded-full border border-gray-200"
          />
        )}
        <div className="text-sm font-medium text-gray-700">
          {session.user.name}
        </div>
        <button
          onClick={() => signOut()}
          className="text-sm text-red-600 hover:text-red-700 font-medium"
        >
          退出
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 w-full">
      <button
        onClick={() => signIn("github")}
        className="px-4 py-2 bg-gray-900 text-white text-sm rounded-lg hover:bg-black transition-colors"
      >
        使用 GitHub 登录
      </button>
      <Link
        href="/login"
        className="px-4 py-2 border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-sm rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-center"
      >
        邮箱登录 / 注册
      </Link>
    </div>
  );
}