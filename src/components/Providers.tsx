/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 21:36:43
 * @LastEditTime: 2026-11-30 21:36:48
 * @LastEditors: didan
 */
// src/components/Providers.tsx
"use client";

import { SessionProvider } from "next-auth/react";

export function Providers({ children }: { children: React.ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}