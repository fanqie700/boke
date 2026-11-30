"use client";

import { useState, useRef, useEffect, type FormEvent, type MouseEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/github-dark.css";

type Message = { role: "user" | "assistant"; content: string };
type Session = { id: string; title: string };

export default function ChatPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetchingHistory, setFetchingHistory] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // 1. 加载左侧会话列表
  const loadSessions = async () => {
    try {
      const res = await fetch("/api/sessions");
      if (!res.ok) throw new Error("加载会话失败");
      const data = await res.json();
      setSessions(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  // 2. 切换会话时，加载历史消息
  useEffect(() => {
    if (!currentSessionId) {
      setMessages([]);
      return;
    }
    
    const loadMessages = async () => {
      setFetchingHistory(true);
      try {
        const res = await fetch(`/api/sessions/${currentSessionId}/messages`);
        const data = await res.json();
        
        // 调试：如果这里打印出 []，说明数据库里没存进去
        console.log(`拉取会话 ${currentSessionId} 的消息:`, data); 
        
        if (Array.isArray(data)) {
          setMessages(data);
        }
      } catch (err) {
        console.error("加载历史消息失败", err);
      } finally {
        setFetchingHistory(false);
      }
    };
    
    loadMessages();
  }, [currentSessionId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // 3. 新建会话
  const handleNewChat = async () => {
    const res = await fetch("/api/sessions", { method: "POST" });
    const newSession = await res.json();
    setSessions((prev) => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
    setMessages([]);
  };

  // 4. 删除会话
  const handleDelete = async (e: MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm("确定要删除这个对话吗？")) return;
    await fetch(`/api/sessions/${id}`, { method: "DELETE" });
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (currentSessionId === id) {
      setCurrentSessionId(null);
      setMessages([]);
    }
  };

  // 5. 发送消息
  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!input.trim() || loading || fetchingHistory) return;

    let activeId = currentSessionId;
    if (!activeId) {
      const res = await fetch("/api/sessions", { method: "POST" });
      const newSession = await res.json();
      activeId = newSession.id;
      setSessions((prev) => [newSession, ...prev]);
      setCurrentSessionId(activeId);
    }

    const newMessages = [...messages, { role: "user", content: input } as Message];
    setMessages([...newMessages, { role: "assistant", content: "" }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages, sessionId: activeId }),
      });

      if (!res.ok || !res.body) throw new Error("请求失败");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let aiContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        aiContent += chunk;

        setMessages((prev) => {
          const last = prev[prev.length - 1];
          return [...prev.slice(0, -1), { ...last, content: aiContent }];
        });
      }
      
      // 生成完毕后刷新列表，更新标题
      loadSessions();
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-full w-full overflow-hidden">
      {/* 左侧：会话列表 */}
      <div className="w-64 bg-white border-r border-gray-200 flex flex-col shrink-0">
        <div className="p-4 border-b border-gray-100">
          <button
            onClick={handleNewChat}
            className="w-full py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors shadow-sm"
          >
            + 新建对话
          </button>
        </div>
        {/* 这里的 overflow-y-auto 配合 pr-2 解决滚动条遮挡问题 */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {sessions.map((s) => (
            <div
              key={s.id}
              onClick={() => setCurrentSessionId(s.id)}
              className={`group flex items-center justify-between px-3 py-2.5 rounded-lg cursor-pointer text-sm transition-colors ${
                currentSessionId === s.id 
                  ? "bg-blue-50 text-blue-700 font-medium" 
                  : "hover:bg-gray-100 text-gray-700"
              }`}
            >
              <span className="truncate flex-1 pr-2">{s.title}</span>
              <button
                onClick={(e) => handleDelete(e, s.id)}
                className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 transition-opacity shrink-0"
                title="删除"
              >
                删除
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 右侧：聊天区 */}
      <div className="flex flex-col flex-1 bg-gray-50 relative">
        {fetchingHistory ? (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-50 bg-opacity-80 z-10">
            <span className="text-gray-400 animate-pulse">加载历史记录中...</span>
          </div>
        ) : null}

        <main className="flex-1 overflow-y-auto p-8">
          <div className="max-w-3xl mx-auto space-y-6">
            {messages.length === 0 && !fetchingHistory && (
              <div className="text-center text-gray-400 mt-32">
                <h3 className="text-2xl font-medium mb-2">有什么我可以帮你的？</h3>
                <p className="text-sm">在下方输入你的问题，或者上传图片</p>
              </div>
            )}
            {messages.map((msg, index) => (
              <div key={index} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-2xl px-6 py-4 ${
                  msg.role === "user" ? "bg-blue-600 text-white" : "bg-white text-gray-800 border shadow-sm"
                }`}>
                  {msg.role === "user" ? (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  ) : (
                    <div className="prose prose-sm md:prose-base max-w-none prose-pre:bg-[#1e1e1e] prose-pre:p-0">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
                        {msg.content}
                      </ReactMarkdown>
                      {loading && index === messages.length - 1 && (
                        <span className="inline-block w-2 h-4 ml-1 bg-gray-400 animate-pulse align-middle" />
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        </main>

        <footer className="p-6 bg-white shrink-0 border-t">
          <form onSubmit={handleSubmit} className="max-w-3xl mx-auto relative shadow-lg rounded-xl">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="输入你的问题，按回车发送..."
              className="w-full border border-gray-200 rounded-xl pl-6 pr-24 py-4 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              disabled={loading || fetchingHistory}
            />
            <button
              type="submit"
              disabled={loading || fetchingHistory || !input.trim()}
              className="absolute right-2 top-2 bottom-2 bg-black text-white px-6 rounded-lg font-medium hover:bg-gray-800 disabled:opacity-50 transition-colors"
            >
              发送
            </button>
          </form>
        </footer>
      </div>
    </div>
  );
}