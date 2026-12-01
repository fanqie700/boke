"use client";

import { useEffect, useState } from "react";

export function SplashScreen() {
  const [isVisible, setIsVisible] = useState(true);
  const [isFading, setIsFading] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  // 替换文案：既有全栈属性，又有极客感
  const fullText = "7+ Years of Crafting Web Experiences...";

  useEffect(() => {
    let currentIndex = 0;
    const interval = setInterval(() => {
      setLoadingText(fullText.slice(0, currentIndex + 1));
      currentIndex++;
      if (currentIndex === fullText.length) clearInterval(interval);
    }, 40);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setIsFading(true), 2000); // 给打字留足时间
    const removeTimer = setTimeout(() => setIsVisible(false), 2500);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    };
  }, []);

  if (!isVisible) return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white dark:bg-gray-950 transition-opacity duration-500 ${
        isFading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-blue-500/10 dark:bg-blue-600/10 rounded-full blur-[100px] animate-pulse"></div>

      <div className="relative z-10 flex flex-col items-center gap-6">
        
        {/* 极简动态 Logo - 换成你的名字拼音 */}
        <div className="flex items-end gap-1.5">
          <span className="text-5xl font-black tracking-tighter text-gray-900 dark:text-white">
            YIMING
          </span>
          {/* 代表“一鸣”的那个点 */}
          <span className="w-3 h-3 rounded-full bg-blue-600 animate-bounce mb-1.5"></span>
        </div>

        {/* 打字机与进度条 */}
        <div className="flex flex-col items-center gap-3 w-72">
          <p className="text-xs font-mono text-gray-500 dark:text-gray-400 h-4 text-center w-full">
            {loadingText}
            <span className="animate-pulse">_</span>
          </p>
          <div className="w-full h-0.5 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
            <div className="h-full bg-blue-600 animate-[loading_1.8s_ease-in-out_forwards]"></div>
          </div>
        </div>

      </div>
    </div>
  );
}