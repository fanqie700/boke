/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-12-01 22:04:41
 * @LastEditTime: 2026-12-02 18:05:16
 * @LastEditors: didan
 */
"use client";

import { Inter } from "next/font/google";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Providers } from "@/components/Providers";
import { UserMenu } from "@/components/UserMenu";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SplashScreen } from "@/components/SplashScreen";
import { useState } from "react";
import { Toaster } from "sonner";

const inter = Inter({ subsets: ["latin"] });

export default function AppShell({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const navItems = [
    { name: "关于我", icon: "🏠", path: "/" },
    { name: "AI 实验室", icon: "💬", path: "/chat" },
    { name: "代码 Agent", icon: "🤖", path: "/agent" },
    { name: "工作流编排", icon: "⚙️", path: "/workflow" },
    { name: "AI 绘画", icon: "🎨", path: "/image" },
    { name: "更新公告", icon: "📢", path: "/changelog" },
  ];

  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className={`${inter.className} flex flex-col md:flex-row h-[100dvh] overflow-hidden bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-colors`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem={false}>
          <Providers>
            <Toaster position="top-center" richColors theme="system" />
            <SplashScreen />
            
            {/* 移动端顶部导航栏 */}
            <header className="md:hidden flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shrink-0 z-20">
              <button onClick={() => setIsMobileMenuOpen(true)} className="p-2 -ml-2 text-gray-600 dark:text-gray-300">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
              </button>
              <span className="font-bold">Yiming.C</span>
              <div className="w-6"></div>
            </header>

            {/* 全局左侧导航栏 */}
            <aside className={`
              fixed md:static inset-y-0 left-0 z-50 bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col shrink-0 transition-all duration-300
              ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
              ${isSidebarCollapsed ? "md:w-[72px]" : "md:w-64"} w-64
            `}>
              <div className="md:hidden flex justify-end p-4">
                 <button onClick={() => setIsMobileMenuOpen(false)} className="text-gray-500 dark:text-gray-400 text-2xl">&times;</button>
              </div>

              {/* PC端 Logo 和 折叠按钮 */}
              <div className={`hidden md:flex p-4 border-b border-gray-200 dark:border-gray-800 items-center ${isSidebarCollapsed ? "justify-center" : "justify-between"}`}>
                {!isSidebarCollapsed && (
                  <div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/logo.png" alt="logo" className="h-8 w-8 rounded-lg object-cover" />
                    <h1 className="text-xl font-black tracking-tighter whitespace-nowrap text-gray-900 dark:text-white">
                      Yiming<span className="text-blue-600">.C</span>
                    </h1>
                  </div>
                )}
                {isSidebarCollapsed && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src="/logo.png" alt="logo" className="h-8 w-8 rounded-lg object-cover" />
                )}
                <button onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)} className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors">
                  {isSidebarCollapsed ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" /></svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" /></svg>
                  )}
                </button>
              </div>
              
              <nav className="flex-1 p-3 space-y-2 overflow-y-auto">
                {navItems.map((item) => {
                  const isActive = pathname === item.path;
                  return (
                    <Link
                      key={item.path}
                      href={item.path}
                      onClick={() => setIsMobileMenuOpen(false)}
                      title={isSidebarCollapsed ? item.name : undefined}
                      className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-all ${
                        isActive
                          ? "bg-blue-600 text-white font-medium shadow-md shadow-blue-200 dark:shadow-none"
                          : "text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-800"
                      } ${isSidebarCollapsed ? "justify-center" : ""}`}
                    >
                      <span className="text-xl">{item.icon}</span>
                      {!isSidebarCollapsed && <span className="whitespace-nowrap">{item.name}</span>}
                    </Link>
                  );
                })}
              </nav>

              <div className={`p-4 border-t border-gray-200 dark:border-gray-800 flex flex-col gap-4 ${isSidebarCollapsed ? "items-center" : ""}`}>
                <ThemeToggle />
                {!isSidebarCollapsed && <UserMenu />}
                {!isSidebarCollapsed && (
                  <div className="text-[11px] font-medium tracking-wide text-gray-400/80 dark:text-gray-500/80">
                    © 2026 程一鸣 · 全栈开发
                  </div>
                )}
              </div>
            </aside>

            {isMobileMenuOpen && (
              <div className="fixed inset-0 bg-black/20 z-40 md:hidden" onClick={() => setIsMobileMenuOpen(false)}/>
            )}

            {/* 右侧主内容区 */}
            <main className="flex-1 min-h-0 overflow-hidden bg-white dark:bg-gray-950 relative transition-colors">
              {children}
            </main>
          </Providers>
        </ThemeProvider>
      </body>
    </html>
  );
}