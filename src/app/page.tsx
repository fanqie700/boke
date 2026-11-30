"use client";

import { useState, useRef, useEffect, type FormEvent } from "react";

type Message = {
  role: "user" | "assistant";
  content: string;
};

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // 每次新消息进来，自动滚到底部
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!input.trim() || loading) return;

    // 1. 添加用户消息
    const newMessages = [...messages, { role: "user", content: input } as Message];
    
    // 2. 预先添加一个空的 AI 消息，用于接收流式内容
    setMessages([...newMessages, { role: "assistant", content: "" }]);
    
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "请求失败");
      }

      if (!res.body) throw new Error("没有返回数据流");

      // 3. 读取流式数据
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let aiContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        // { stream: true } 防止中文字符被截断产生乱码
        const chunk = decoder.decode(value, { stream: true });
        aiContent += chunk;

        // 4. 实时更新最后一条 AI 消息的内容
        setMessages((prev) => {
          const lastMessage = prev[prev.length - 1];
          const updatedMessage = { ...lastMessage, content: aiContent };
          return [...prev.slice(0, -1), updatedMessage];
        });
      }
    } catch (error) {
      console.error(error);
      // 如果出错，把最后那条空消息替换成错误提示
      setMessages((prev) => {
        const lastMessage = prev[prev.length - 1];
        const updatedMessage = { 
          ...lastMessage, 
          content: `❌ 出错了：${error instanceof Error ? error.message : "未知错误"}` 
        };
        return [...prev.slice(0, -1), updatedMessage];
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      {/* 顶部标题 */}
      <header className="bg-white border-b px-6 py-4 shadow-sm shrink-0">
        <h1 className="text-xl font-bold text-gray-800">极简 AI 助手 (流式版)</h1>
      </header>

      {/* 聊天记录区 */}
      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {messages.length === 0 && (
            <div className="text-center text-gray-400 mt-20">
              你好！我是 AI 助手，有什么可以帮你的吗？
            </div>
          )}

          {messages.map((msg, index) => (
            <div
              key={index}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[80%] rounded-lg p-4 ${
                  msg.role === "user"
                    ? "bg-blue-600 text-white"
                    : "bg-white text-gray-800 border shadow-sm"
                }`}
              >
                {/* 处理换行符 */}
                <div className="whitespace-pre-wrap leading-relaxed">
                  {msg.content}
                  {/* 如果是最后一条 AI 消息且正在加载，显示闪烁光标 */}
                  {loading && index === messages.length - 1 && msg.role === "assistant" && (
                    <span className="inline-block w-2 h-4 ml-1 bg-gray-500 animate-pulse align-middle" />
                  )}
                </div>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      </main>

      {/* 底部输入区 */}
      <footer className="bg-white border-t p-4 shrink-0">
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto flex gap-4">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="输入你想问的问题..."
            className="flex-1 border rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="bg-blue-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            发送
          </button>
        </form>
      </footer>
    </div>
  );
}