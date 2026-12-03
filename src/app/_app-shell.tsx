/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-12-01 22:04:41
 * @LastEditTime: 2026-12-03 17:43:50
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
import { Home, MessageSquare, Bot, Workflow, Palette, Megaphone, ScanEye, Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";

const inter = Inter({ subsets: ["latin"] });

export default function AppShell({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const navItems = [
    { name: "关于我", icon: Home, path: "/" },
    { name: "AI 实验室", icon: MessageSquare, path: "/chat" },
    { name: "代码 Agent", icon: Bot, path: "/agent" },
    { name: "工作流编排", icon: Workflow, path: "/workflow" },
    { name: "AI 绘画", icon: Palette, path: "/image" },
    { name: "图片识别", icon: ScanEye, path: "/vision" },
    { name: "更新公告", icon: Megaphone, path: "/changelog" },
  ];

  const primaryTabs = navItems.slice(0, 4);
  const moreTabs = navItems.slice(4);

  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className={`${inter.className} flex flex-col md:flex-row h-[100dvh] overflow-hidden text-ink transition-colors`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem={false}>
          <Providers>
            <Toaster position="top-center" richColors theme="system" />
            <SplashScreen />
            
            {/* 移动端顶部栏：仅保留品牌，导航移至底部 Tab */}
            <header className="md:hidden flex items-center justify-center gap-2 px-4 py-2.5 border-b border-line glass shrink-0 z-20">
              <span className="relative flex h-7 w-7 items-center justify-center">
                <span className="absolute inset-0 rounded-lg bg-brand/30 blur-[6px]" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo.png" alt="logo" className="relative h-6 w-6 rounded-md object-cover ring-1 ring-white/20" />
              </span>
              <span className="font-bold text-[15px] tracking-tight text-ink">
                Yiming<span className="text-gradient">.C</span>
              </span>
            </header>

            {/* 全局左侧导航栏（仅桌面端，移动端改用底部 Tab） */}
            <aside className={`
              sidebar-glow hidden md:flex fixed md:static inset-y-0 left-0 z-50 glass border-r border-line flex-col shrink-0 transition-all duration-300 md:translate-x-0
              ${isSidebarCollapsed ? "md:w-[72px]" : "md:w-64"}
            `}>
              <div className="md:hidden flex justify-end p-4">
                 <button onClick={() => setIsMobileMenuOpen(false)} className="text-ink-subtle text-2xl">&times;</button>
              </div>

              {/* PC端 Logo 和 折叠按钮 */}
              <div className={`hidden md:flex p-4 border-b border-line items-center ${isSidebarCollapsed ? "justify-center" : "justify-between"}`}>
                {!isSidebarCollapsed && (
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-9 w-9 items-center justify-center">
                      <span className="absolute inset-0 rounded-lg bg-brand/30 blur-[8px]" />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/logo.png" alt="logo" className="relative h-8 w-8 rounded-lg object-cover ring-1 ring-white/20" />
                    </span>
                    <h1 className="text-xl font-black tracking-tighter whitespace-nowrap text-ink">
                      Yiming<span className="text-gradient">.C</span>
                    </h1>
                  </div>
                )}
                {isSidebarCollapsed && (
                  <span className="relative flex h-9 w-9 items-center justify-center">
                    <span className="absolute inset-0 rounded-lg bg-brand/30 blur-[8px]" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/logo.png" alt="logo" className="relative h-8 w-8 rounded-lg object-cover ring-1 ring-white/20" />
                  </span>
                )}
                <button
                  onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                  className="p-1.5 rounded-lg text-ink-muted hover:bg-surface-hover hover:text-ink transition-colors"
                  aria-label={isSidebarCollapsed ? "展开侧栏" : "收起侧栏"}
                >
                  {isSidebarCollapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
                </button>
              </div>
              
              <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
                {!isSidebarCollapsed && (
                  <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-subtle">
                    导航
                  </div>
                )}
                {navItems.map((item) => {
                  const isActive = pathname === item.path;
                  return (
                    <Link
                      key={item.path}
                      href={item.path}
                      onClick={() => setIsMobileMenuOpen(false)}
                      title={isSidebarCollapsed ? item.name : undefined}
                      className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all ${
                        isActive
                          ? "bg-brand text-white font-medium shadow-lg shadow-brand/25"
                          : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                      } ${isSidebarCollapsed ? "justify-center" : ""}`}
                    >
                      {isActive && (
                        <span className="absolute -left-3 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand" />
                      )}
                      <item.icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "" : "opacity-80 group-hover:opacity-100"}`} />
                      {!isSidebarCollapsed && <span className="whitespace-nowrap">{item.name}</span>}
                    </Link>
                  );
                })}
              </nav>

              <div className={`p-4 border-t border-line flex flex-col gap-4 ${isSidebarCollapsed ? "items-center" : ""}`}>
                <ThemeToggle />
                {!isSidebarCollapsed && <UserMenu />}
                {!isSidebarCollapsed && (
                  <div className="text-[11px] font-medium tracking-wide text-ink-subtle">
                    © 2026 程一鸣 · 全栈开发
                  </div>
                )}
              </div>
            </aside>

            {isMobileMenuOpen && (
              <div className="fixed inset-0 bg-black/20 z-40 md:hidden" onClick={() => setIsMobileMenuOpen(false)} />
            )}

            {/* 右侧主内容区：移动端底部预留 Tab 栏高度 */}
            <main className="flex-1 min-h-0 flex flex-col overflow-hidden relative transition-colors">
              <div className="flex-1 min-h-0 overflow-hidden mb-[calc(60px+env(safe-area-inset-bottom))] md:mb-0">
                {children}
              </div>
            </main>

            {/* 移动端底部 Tab 栏 */}
            <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 flex items-stretch glass border-t border-line pb-[env(safe-area-inset-bottom)]">
              {primaryTabs.map((item) => {
                const isActive = pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    href={item.path}
                    className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 py-2 transition-colors ${
                      isActive
                        ? "text-brand"
                        : "text-ink-subtle active:bg-surface-hover"
                    }`}
                  >
                    {isActive && (
                      <span className="absolute top-0 h-0.5 w-8 rounded-full bg-brand shadow-[0_0_8px_0] shadow-brand/50" />
                    )}
                    <item.icon className={`h-[18px] w-[18px] ${isActive ? "drop-shadow-[0_0_6px_var(--brand)]" : ""}`} />
                    <span className={`text-[10px] leading-tight ${isActive ? "font-semibold" : "font-medium"}`}>
                      {item.name.replace("AI 实验室", "聊天").replace("代码 Agent", "Agent").replace("工作流编排", "工作流")}
                    </span>
                  </Link>
                );
              })}
              <button
                onClick={() => setIsMobileMenuOpen(true)}
                className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 py-2 transition-colors ${
                  moreTabs.some((m) => m.path === pathname)
                    ? "text-brand"
                    : "text-ink-subtle active:bg-surface-hover"
                }`}
              >
                {moreTabs.some((m) => m.path === pathname) && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-brand shadow-[0_0_8px_0] shadow-brand/50" />
                )}
                <Menu className="h-[18px] w-[18px]" />
                <span className={`text-[10px] leading-tight ${moreTabs.some((m) => m.path === pathname) ? "font-semibold" : "font-medium"}`}>
                  更多
                </span>
              </button>
            </nav>

            {/* 移动端「更多」抽屉（自底部弹出） */}
            {isMobileMenuOpen && (
              <div
                className="md:hidden fixed inset-0 z-50 flex items-end bg-black/30"
                onClick={() => setIsMobileMenuOpen(false)}
              >
                <div
                  className="w-full rounded-t-2xl glass border-t border-line pb-[env(safe-area-inset-bottom)] animate-in slide-in-from-bottom duration-200"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex justify-center pt-2.5 pb-1.5">
                    <span className="h-1 w-9 rounded-full bg-line" />
                  </div>
                  <div className="px-5 pb-2 text-[11px] font-semibold tracking-[0.16em] text-ink-subtle uppercase">
                    更多功能
                  </div>
                  <div className="px-2 pb-3">
                    {moreTabs.map((item) => {
                      const isActive = pathname === item.path;
                      return (
                        <Link
                          key={item.path}
                          href={item.path}
                          onClick={() => setIsMobileMenuOpen(false)}
                          className={`flex items-center gap-3 rounded-xl px-3 py-3 ${
                            isActive
                              ? "bg-brand-soft text-brand-soft-text"
                              : "text-ink-secondary active:bg-surface-hover"
                          }`}
                        >
                          <item.icon className="h-5 w-5" />
                          <span className="text-[15px] font-medium">{item.name}</span>
                        </Link>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-4 border-t border-line px-5 py-3">
                    <div className="flex items-center gap-3">
                      <ThemeToggle />
                      <UserMenu />
                    </div>
                    <button
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="rounded-lg bg-surface-hover px-4 py-2 text-sm font-medium text-ink-secondary"
                    >
                      关闭
                    </button>
                  </div>
                </div>
              </div>
            )}
          </Providers>
        </ThemeProvider>
      </body>
    </html>
  );
}