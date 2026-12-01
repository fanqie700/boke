"use client";

import { ThemeProvider as NextThemesProvider, type ThemeProviderProps } from "next-themes";

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  // 强制禁用 enableSystem，避免在 React 19 中注入 <script> 标签引发警告
  return (
    <NextThemesProvider {...props} enableSystem={false}>
      {children}
    </NextThemesProvider>
  );
}