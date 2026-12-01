/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-12-01 18:01:23
 * @LastEditTime: 2026-12-01 18:01:29
 * @LastEditors: didan
 */
// src/app/chat/loading.tsx
export default function ChatLoading() {
  return (
    <div className="flex h-full w-full overflow-hidden bg-white dark:bg-gray-950">
      {/* 左侧骨架 */}
      <div className="w-64 border-r border-gray-200 dark:border-gray-800 p-4 space-y-4">
        <div className="h-10 bg-gray-100 dark:bg-gray-900 rounded-lg animate-pulse"></div>
        <div className="h-8 bg-gray-50 dark:bg-gray-900/50 rounded-lg animate-pulse w-5/6"></div>
        <div className="h-8 bg-gray-50 dark:bg-gray-900/50 rounded-lg animate-pulse w-4/6"></div>
        <div className="h-8 bg-gray-50 dark:bg-gray-900/50 rounded-lg animate-pulse w-full"></div>
      </div>
      
      {/* 右侧主体骨架 */}
      <div className="flex-1 p-8 space-y-6">
        <div className="flex justify-end">
          <div className="w-1/2 h-16 bg-gray-100 dark:bg-gray-900 rounded-2xl animate-pulse"></div>
        </div>
        <div className="space-y-3">
          <div className="w-8 h-8 bg-gray-100 dark:bg-gray-900 rounded-full animate-pulse"></div>
          <div className="w-full h-4 bg-gray-50 dark:bg-gray-900/50 rounded animate-pulse"></div>
          <div className="w-5/6 h-4 bg-gray-50 dark:bg-gray-900/50 rounded animate-pulse"></div>
          <div className="w-4/6 h-4 bg-gray-50 dark:bg-gray-900/50 rounded animate-pulse"></div>
        </div>
      </div>
    </div>
  );
}