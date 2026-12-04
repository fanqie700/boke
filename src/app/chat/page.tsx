"use client";

import { useState, useRef, useEffect, type FormEvent, type MouseEvent, type KeyboardEvent } from "react";
import { useSession } from "next-auth/react";
import dynamic from "next/dynamic";

const MarkdownRender = dynamic(() => import("@/components/MarkdownRender"), {
  loading: () => <div className="h-4 w-2/3 animate-pulse rounded bg-surface-muted" />,
});
import "highlight.js/styles/github-dark.css";
import { toast } from "sonner";
import React, { memo, useCallback } from "react";
import { buildChatPrompt, type ChatRole } from "@/lib/prompts";
import { peekCache, fetchCached } from "@/lib/use-cached-fetch";
import { compressImageToDataUrl, estimateDataUrlBytes } from "@/lib/image";

type Message = { role: "user" | "assistant"; content: string };
type Session = { id: string; title: string };
type UploadedFile = { name: string; size: number; content: string };

const roles: { id: ChatRole; name: string }[] = [
  { id: "default", name: "默认助手" },
  { id: "resume", name: "简历专家" },
  { id: "coder", name: "代码审查" },
];

const welcomePrompts = [
  { title: "👨‍💻 前端代码审查", desc: "帮我审查一段 React 代码", text: "你是一个资深前端专家。请帮我审查以下 React 代码，指出潜在的性能问题并给出优化建议：\n\n" },
  { title: "📝 简历亮点提取", desc: "帮我用 STAR 法则优化简历", text: "你是一个资深的 HR 和技术面试官。请帮我将以下项目经历用 STAR 法则（情境、任务、行动、结果）重新包装，使其更具专业感和说服力：\n\n" },
  { title: "🤖 解释复杂概念", desc: "用通俗易懂的话解释技术", text: "请用通俗易懂、生动形象的语言，向一个刚入行的前端新手解释什么是「防抖」和「节流」，并给出代码示例。" },
];

type PublicModel = {
  id: string;
  label: string;
  provider: string;
  providerName: string;
  capability: string;
  paid?: boolean;
};

const baseModelOptions = [
  { id: "glm-4-flash", name: "GLM-4 Flash", premium: false },
  { id: "glm-4-air", name: "GLM-4 Air", premium: false },
  { id: "glm-4-plus", name: "GLM-4 Plus (旗舰)", premium: false },
  { id: "glm-5.3-flashx", name: "GLM-5.3 FlashX (极速)", premium: true },
  { id: "glm-5.3-flash", name: "GLM-5.3 Flash", premium: true },
  { id: "search-pro", name: "Search Pro (联网)", premium: true },
  { id: "search-std", name: "Search Std (联网)", premium: true },
  { id: "search-pro-quark", name: "Search Quark (夸克)", premium: true },
  { id: "search-pro-sogou", name: "Search Sogou (搜狗)", premium: true },
];

export default function ChatPage() {
  const { status } = useSession();
  const isAuthed = status === "authenticated";
  
  const [sessions, setSessions] = useState<Session[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<UploadedFile | null>(null);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetchingHistory, setFetchingHistory] = useState(false);
  const [hasMerged, setHasMerged] = useState(false);
  const [isChatListOpen, setIsChatListOpen] = useState(false);
  const [isChatListCollapsed, setIsChatListCollapsed] = useState(false);
  const [selectedModel, setSelectedModel] = useState("glm-4-flash");
  const [extraModels, setExtraModels] = useState<{ id: string; name: string; premium: boolean }[]>([]);

  const allModels = [...baseModelOptions, ...extraModels];

  useEffect(() => {
    fetch("/api/models")
      .then((r) => r.json())
      .then((data) => {
        const chat = (data.models || []).filter(
          (m: PublicModel) => m.provider !== "zhipu" && m.capability === "chat"
        );
        setExtraModels(
          chat.map((m: PublicModel) => ({
            id: m.id,
            name: `${m.label}（${m.providerName}${m.paid ? "·计费" : ""}）`,
            premium: true,
          }))
        );
      })
      .catch(() => {});
  }, []);

  // 未登录时若选中的是高级模型，自动退回基础模型（防止退出登录后残留）
  useEffect(() => {
    if (!isAuthed && allModels.find((m) => m.id === selectedModel)?.premium) {
      setSelectedModel("glm-4-flash");
    }
  }, [isAuthed, selectedModel, extraModels]);
  const [selectedRole, setSelectedRole] = useState("default");

  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editInput, setEditInput] = useState("");
  const [showScrollButtons, setShowScrollButtons] = useState({ top: false, bottom: false });

  const WINDOW_SIZE = 30;
  const WINDOW_THRESHOLD = 60;
  const [visibleCount, setVisibleCount] = useState(WINDOW_SIZE);
  const renderStart = messages.length > WINDOW_THRESHOLD ? Math.max(0, messages.length - visibleCount) : 0;
  const userMsgIndexMap = (() => {
    const map: number[] = [];
    let count = 0;
    for (let i = 0; i < messages.length; i++) {
      map[i] = count;
      if (messages[i].role === "user") count++;
    }
    return map;
  })();
  
  const mainScrollRef = useRef<HTMLElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  
  // 🔥 新增：防抖 Ref，防止卡片连点触发多次请求
  const isSendingRef = useRef(false);
  const isComposingRef = useRef(false);

  const getClientId = () => {
    if (typeof window === "undefined") return null;
    let id = localStorage.getItem("ai_client_id");
    if (!id) {
      id = "guest_" + Math.random().toString(36).substring(2, 15);
      localStorage.setItem("ai_client_id", id);
    }
    return id;
  };

  const loadSessions = async (useCache = false) => {
    try {
      const clientId = localStorage.getItem("ai_client_id");
      const url = clientId ? `/api/sessions?clientId=${clientId}` : "/api/sessions";
      if (useCache) {
        const cached = peekCache<Session[]>(`sessions:${clientId ?? "guest"}`);
        if (cached) {
          setSessions(cached);
          return;
        }
      }
      const data = await fetchCached<Session[]>(`sessions:${clientId ?? "guest"}`, url);
      setSessions(data);
    } catch (err) {}
  };

  useEffect(() => {
    const mergeData = async () => {
      if (status === "authenticated" && !hasMerged) {
        const clientId = localStorage.getItem("ai_client_id");
        if (clientId) {
          try {
            await fetch("/api/sessions/merge", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ clientId }),
            });
            localStorage.removeItem("ai_client_id");
            setHasMerged(true);
            loadSessions(); 
          } catch (e) {}
        } else {
          setHasMerged(true);
          loadSessions();
        }
      }
    };
    mergeData();
  }, [status, hasMerged]);

  useEffect(() => {
    getClientId();
    loadSessions(true);
  }, []);

  useEffect(() => {
    if (!currentSessionId) {
      setMessages([]);
      return;
    }
    const loadMessages = async () => {
      setFetchingHistory(true);
      try {
        const cid = localStorage.getItem("ai_client_id");
        const res = await fetch(
          `/api/sessions/${currentSessionId}/messages${cid ? `?clientId=${cid}` : ""}`
        );
        if (!res.ok) throw new Error("请求失败");
        const data = await res.json();
        if (!isSendingRef.current && Array.isArray(data)) {
          setMessages(data);
          setVisibleCount(30);
        }
      } catch (err) {
        if (!isSendingRef.current) setMessages([]);
      } finally {
        setFetchingHistory(false);
      }
    };
    loadMessages();
  }, [currentSessionId]);

  useEffect(() => {
    if (!loading && messages.length > 0 && isNearBottom()) {
      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    }
  }, [messages.length]);

  const handleScroll = () => {
    if (!mainScrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = mainScrollRef.current;
    const showTop = scrollTop > 300;
    const showBottom = scrollHeight - scrollTop - clientHeight > 150;
    setShowScrollButtons({ top: showTop, bottom: showBottom });
  };

  const scrollToTop = () => mainScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });

  const isNearBottom = () => {
    const el = mainScrollRef.current;
    if (!el) return false;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  // 🔥 使用 requestAnimationFrame 优化滚动，避免阻塞主线程
  const scrollToBottom = () => {
    if (!mainScrollRef.current) return;
    window.requestAnimationFrame(() => {
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = mainScrollRef.current.scrollHeight;
      }
    });
  };

  const stopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setLoading(false);
      isSendingRef.current = false;
    }
  };

  const loadImageFile = useCallback(async (file: File) => {
    const maxBytes = 4 * 1024 * 1024;
    try {
      const dataUrl = await compressImageToDataUrl(file, 1568, 0.8, maxBytes);
      if (estimateDataUrlBytes(dataUrl) > maxBytes) {
        toast.error("图片过大，请换一张更小的图片");
        return;
      }
      setSelectedImage(dataUrl);
    } catch {
      toast.error("图片读取失败");
    }
  }, []);

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            loadImageFile(file);
            toast.success("已粘贴图片");
            return;
          }
        }
      }
    },
    [loadImageFile]
  );

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (file.type.startsWith("image/")) {
      loadImageFile(file);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setLoading(true);
    try {
      let text = "";
      if (file.name.endsWith(".pdf")) {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          text += content.items.map((item: any) => item.str).join(" ") + "\n";
        }
      } else if (file.name.endsWith(".docx")) {
        const mammoth = await import("mammoth");
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer); 
        const result = await mammoth.extractRawText({ buffer });
        text = result.value;
      } else if (file.name.endsWith(".txt") || file.name.endsWith(".md")) {
        text = await file.text();
      } else {
        throw new Error("目前仅支持 .pdf, .docx, .txt, .md 以及图片格式");
      }

      setSelectedFile({ name: file.name, size: file.size, content: text });
      toast.success(`成功解析文件：${file.name}`);
    } catch (err: any) {
      console.error(err);
      toast.error("解析文件失败：" + err.message);
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = ""; 
    }
  };

  const handleCopy = useCallback((text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("已复制到剪贴板");
  }, []);


  const handleDownloadMarkdown = useCallback((content: string) => {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `AI_回答_${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("回答已下载");
  }, []);

  const handleNewChat = async () => {
    const clientId = localStorage.getItem("ai_client_id");
    const res = await fetch("/api/sessions", { 
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: clientId || undefined })
    });
    const newSession = await res.json();
    setSessions((prev) => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
    setMessages([]);
    setIsChatListOpen(false);
  };

  const handleDelete = async (e: MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm("确定要删除这个对话吗？")) return;
    const cid = localStorage.getItem("ai_client_id");
    await fetch(`/api/sessions/${id}${cid ? `?clientId=${cid}` : ""}`, { method: "DELETE" });
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (currentSessionId === id) {
      setCurrentSessionId(null);
      setMessages([]);
    }
  };

  async function sendChatRequest(msgs: Message[], activeId: string, img: string | null = null) {
    setLoading(true);
    isSendingRef.current = true; // 🔥 锁定状态
    abortControllerRef.current = new AbortController();

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          messages: msgs,
          sessionId: activeId,
          imageDataUrl: img,
          model: selectedModel,
          role: selectedRole,
          systemPrompt: buildChatPrompt(selectedRole as ChatRole),
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!res.ok || !res.body) {
        if (res.status === 429) {
          toast.error("请求过于频繁，请稍后再试"); 
          throw new Error("限流");
        }
        if (res.status === 403) {
          toast.error("该模型需要登录后使用，请先登录");
          throw new Error("需登录");
        }
        throw new Error("请求失败");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let aiContent = "";
      
      // 🔥 性能优化：节流渲染，防止高频触发 React 重渲染
      let lastRenderTime = 0;
      const RENDER_INTERVAL = 50; // 每 50ms 才渲染一次

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        aiContent += chunk;

        const now = Date.now();
        // 如果距离上次渲染超过 50ms，或者流结束了，才去更新 UI
        if (now - lastRenderTime > RENDER_INTERVAL || done) {
          lastRenderTime = now;
          
          setMessages((prev) => {
            const newMsgs = [...prev];
            let lastAssistantIndex = newMsgs.length - 1;
            while (lastAssistantIndex >= 0 && newMsgs[lastAssistantIndex].role !== "assistant") {
              lastAssistantIndex--;
            }
            if (lastAssistantIndex >= 0) {
              newMsgs[lastAssistantIndex] = { ...newMsgs[lastAssistantIndex], content: aiContent };
            } else {
              newMsgs.push({ role: "assistant", content: aiContent });
            }
            return newMsgs;
          });
        }
        
        if (isNearBottom()) scrollToBottom();
      }
      loadSessions();
    } catch (error: any) {
      if (error.name !== "AbortError" && error.message !== "限流" && error.message !== "需登录") {
        console.error(error);
        toast.error("网络异常或服务器错误");
      }
    } finally {
      setLoading(false);
      isSendingRef.current = false; // 🔥 解锁状态
      abortControllerRef.current = null;
    }
  }

  // 🔥 修复：支持直接传入文字（解决卡片连点 Bug）
  async function handleSubmit(e?: FormEvent, directText?: string) {
    if (e) e.preventDefault();
    const textToSend = directText !== undefined ? directText : input;
    
    if ((!textToSend.trim() && !selectedImage && !selectedFile) || loading || fetchingHistory || isSendingRef.current) return;

    let activeId = currentSessionId;
    if (!activeId) {
      const clientId = localStorage.getItem("ai_client_id");
      const res = await fetch("/api/sessions", { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: clientId || undefined })
      });
      const newSession = await res.json();
      activeId = newSession.id;
      setSessions((prev) => [newSession, ...prev]);
      setCurrentSessionId(activeId);
    }

    let displayContent = textToSend;
    if (selectedImage) displayContent += `\n\n![上传的图片](${selectedImage})`;
    if (selectedFile) displayContent += `\n\n📎 **已上传附件：${selectedFile.name}**`;
    if (!displayContent.trim()) displayContent = "请分析我上传的内容";

    const newMessages = [...messages, { role: "user", content: displayContent } as Message];
    setMessages([...newMessages, { role: "assistant", content: "" }]);
    
    let actualPrompt = textToSend || "请分析我上传的内容";
    if (selectedFile) {
      actualPrompt += `\n\n[以下是文档《${selectedFile.name}》的完整内容]\n${selectedFile.content}\n[文档内容结束]`;
    }

    const textMsgs: Message[] = [
      ...messages, 
      { role: "user", content: actualPrompt }
    ];
    
    const currentImage = selectedImage;
    setInput("");
    setSelectedImage(null);
    setSelectedFile(null);

    await sendChatRequest(textMsgs, activeId!, currentImage);
  }

  const handleEditSubmit = async (e: FormEvent, index: number) => {
    e.preventDefault();
    if (!editInput.trim() || !currentSessionId || loading) return;
    const newMessages = messages.slice(0, index);
    newMessages.push({ role: "user", content: editInput });
    setMessages([...newMessages, { role: "assistant", content: "" }]);
    setEditingIndex(null);
    await sendChatRequest(newMessages, currentSessionId, null);
  };

  const handleRegenerate = async () => {
    if (loading || !currentSessionId || messages.length < 2) return;
    const lastUserMsgIndex = messages.map(m => m.role).lastIndexOf("user");
    if (lastUserMsgIndex === -1) return;

    const truncatedMessages = messages.slice(0, lastUserMsgIndex + 1);
    setMessages([...truncatedMessages, { role: "assistant", content: "" }]);

    await sendChatRequest(truncatedMessages, currentSessionId, null);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      if (isComposingRef.current || e.nativeEvent.isComposing) return; 
      e.preventDefault();
      handleSubmit();
    }
  };

  const userQuestions = messages.filter(m => m.role === "user");
  const scrollToMessage = (targetUserIndex: number) => {
    const targetMsgIndex = messages.findIndex((m, i) => m.role === "user" && userMsgIndexMap[i] === targetUserIndex);
    if (targetMsgIndex === -1) return;
    const need = messages.length - targetMsgIndex;
    if (need > visibleCount) {
      setVisibleCount(need);
    }
    requestAnimationFrame(() => {
      const el = document.getElementById(`msg-anchor-${targetUserIndex}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <div className="flex h-full w-full overflow-hidden relative">
      {/* 📱 移动端顶部栏 */}
      <div className="md:hidden absolute top-0 left-0 right-0 glass border-b border-line p-3 flex justify-between items-center z-20 transition-colors">
        <button onClick={() => setIsChatListOpen(true)} className="flex items-center text-sm font-medium text-ink-secondary bg-surface-hover px-3 py-1.5 rounded-lg">
          <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>记录
        </button>
        <select value={selectedModel} onChange={(e) => setSelectedModel(e.target.value)} className="bg-transparent border-none text-sm font-medium text-ink focus:outline-none">
          {allModels.map((m) => (
            <option key={m.id} value={m.id} disabled={m.premium && !isAuthed}>{m.premium && !isAuthed ? "🔒 " : ""}{m.name}</option>
          ))}
        </select>
        <div className="w-16"></div>
      </div>

      {/* 💻/📱 左侧历史会话列表 */}
      <div className={`
        fixed md:static inset-y-0 left-0 z-40 bg-surface-muted/60 backdrop-blur border-r border-line flex flex-col shrink-0 transition-all duration-300
        ${isChatListOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        ${isChatListCollapsed ? "md:w-0 md:opacity-0 md:overflow-hidden" : "w-64 md:w-64 md:opacity-100"}
      `}>
        <div className="p-4 border-b border-line flex justify-between items-center mt-12 md:mt-0">
          <button onClick={handleNewChat} className="btn-shine flex-1 py-2.5 bg-brand text-white rounded-xl font-medium hover:brightness-110 transition-all shadow-lg shadow-brand/20">
            + 新建对话
          </button>
          <button onClick={() => setIsChatListCollapsed(true)} className="hidden md:block ml-2 p-2 text-ink-subtle hover:text-ink transition-colors" title="收起列表">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          </button>
          <button onClick={() => setIsChatListOpen(false)} className="md:hidden ml-3 text-ink-subtle text-2xl leading-none">&times;</button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {sessions.map((s) => (
            <div key={s.id} onClick={() => { setCurrentSessionId(s.id); setIsChatListOpen(false); }} className={`group flex items-center justify-between px-3 py-2.5 rounded-lg cursor-pointer text-sm transition-colors ${currentSessionId === s.id ? "bg-brand-soft text-brand-soft-text font-medium" : "hover:bg-surface-hover text-ink-secondary"}`}>
              <span className="truncate flex-1 pr-2">{s.title}</span>
              <button onClick={(e) => handleDelete(e, s.id)} className="opacity-0 group-hover:opacity-100 text-ink-subtle hover:text-red-500 transition-opacity shrink-0">删除</button>
            </div>
          ))}
        </div>
      </div>

      {isChatListOpen && <div className="fixed inset-0 bg-black/20 z-30 md:hidden" onClick={() => setIsChatListOpen(false)} />}

      {/* 💬 核心聊天区 */}
      <div className="flex flex-col flex-1 relative h-full transition-colors overflow-hidden">
        
        <div className="hidden md:flex absolute top-0 left-0 right-0 p-4 border-b border-line glass z-10 justify-between items-center">
           <div>
            {isChatListCollapsed && (
              <button onClick={() => setIsChatListCollapsed(false)} className="p-2 bg-surface-hover hover:bg-line rounded-lg text-ink-secondary transition-colors" title="展开历史记录">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
              </button>
            )}
           </div>
           <select value={selectedModel} onChange={(e) => setSelectedModel(e.target.value)} className="max-w-[220px] truncate bg-surface border border-line rounded-lg px-3 py-1.5 text-sm font-medium focus:outline-none shadow-sm cursor-pointer text-ink">
            <optgroup label="基础模型（无需登录）">
              {allModels.filter(m => !m.premium).map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </optgroup>
            <optgroup label={isAuthed ? "高级模型（已解锁）" : "高级模型（需登录）"}>
              {allModels.filter(m => m.premium).map((m) => (
                <option key={m.id} value={m.id} disabled={!isAuthed}>{isAuthed ? "" : "🔒 "}{m.name}</option>
              ))}
            </optgroup>
          </select>
        </div>

        <main ref={mainScrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto p-4 md:p-8 pt-16 md:pt-20 scroll-smooth relative">
          <div className="max-w-3xl mx-auto space-y-6 pb-20">
            
            {/* 快捷提问卡片 */}
            {messages.length === 0 && !fetchingHistory && (
              <div className="mt-16 flex flex-col items-center animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-soft text-brand mb-6 ring-1 ring-brand/20">
                  <span className="absolute inset-0 rounded-2xl bg-brand/20 blur-xl" />
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                </div>
                <h3 className="text-2xl font-bold mb-2 text-ink">Yiming <span className="text-gradient">AI 助手</span></h3>
                <p className="text-sm text-ink-muted mb-8">你可以发文字、传图片，或者试试下面这些提问：</p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-2xl px-4">
                  {welcomePrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        // 只填入输入框，不直接发送
                        setInput(prompt.text);
                        // （可选）让输入框自动获取焦点
                        setTimeout(() => {
                          const textarea = document.querySelector('textarea');
                          if (textarea) textarea.focus();
                        }, 50);
                      }}
                      disabled={loading}
                      className="glow-card p-4 text-left border border-line rounded-xl bg-surface group disabled:opacity-50"
                    >
                      <div className="font-semibold text-ink mb-1 group-hover:text-brand transition-colors">{prompt.title}</div>
                      <div className="text-xs text-ink-muted">{prompt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
            
            {renderStart > 0 && (
              <div className="flex justify-center py-2">
                <button
                  onClick={() => setVisibleCount((c) => c + WINDOW_SIZE)}
                  className="px-4 py-2 text-sm text-ink-muted hover:text-brand bg-surface border border-line rounded-full shadow-sm transition-colors"
                >
                  加载更早的 {Math.min(WINDOW_SIZE, renderStart)} 条消息（共 {messages.length} 条）
                </button>
              </div>
            )}

            {messages.slice(renderStart).map((msg, relIndex) => {
              const index = renderStart + relIndex;
              const userMsgIndex = userMsgIndexMap[index] ?? 0;
              const isLastMessage = index === messages.length - 1;
              return (
                <div key={index} id={`msg-anchor-${userMsgIndex}`} className="scroll-mt-24">
                  {msg.role === "user" ? (
                    <div className="flex flex-col items-end mb-6 group relative">
                      {editingIndex === index ? (
                        <form onSubmit={(e) => handleEditSubmit(e, index)} className="w-full max-w-[90%] flex flex-col gap-2">
                          <textarea
                            value={editInput}
                            onChange={(e) => setEditInput(e.target.value)}
                            className="w-full bg-surface border border-brand/60 rounded-2xl px-5 py-3 text-base text-ink focus:outline-none focus:ring-2 focus:ring-brand shadow-sm"
                            rows={3}
                          />
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setEditingIndex(null)} className="px-4 py-1.5 text-sm bg-surface-hover hover:bg-line rounded-lg text-ink-secondary">取消</button>
                            <button type="submit" className="px-4 py-1.5 text-sm bg-brand text-white hover:brightness-110 rounded-lg shadow-sm shadow-brand/20">发送</button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="bg-gradient-to-br from-brand to-blue-600 text-white px-5 py-3 rounded-2xl rounded-tr-sm max-w-[90%] text-base shadow-lg shadow-brand/25">
                            <div className="prose prose-sm md:prose-base max-w-none prose-p:my-0 prose-img:rounded-xl prose-img:max-h-64 prose-img:my-2 prose-invert">
                              <MarkdownRender content={msg.content} isUser />
                            </div>
                          </div>
                          <div className="flex gap-2 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => handleCopy(msg.content)} className="p-1.5 text-ink-subtle hover:text-brand bg-surface border border-line rounded-md shadow-sm" title="复制">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                            </button>
                            <button onClick={() => { setEditingIndex(index); setEditInput(msg.content); }} className="p-1.5 text-ink-subtle hover:text-brand bg-surface border border-line rounded-md shadow-sm" title="编辑">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 w-full mb-8 group relative">
                      <div className="flex items-center gap-2 mb-1">
                        <div className="relative w-6 h-6 rounded-full bg-gradient-to-br from-brand to-cyan-500 text-white flex items-center justify-center text-xs font-bold shadow-sm shadow-brand/25">AI</div>
                        <span className="text-sm font-medium text-ink-muted">助手</span>
                      </div>
                      <div className="prose prose-sm md:prose-base max-w-none dark:prose-invert text-ink">
                        <MarkdownRender content={msg.content} />
                        
                        {loading && isLastMessage && msg.content === "" && (
                           <div className="flex space-x-1 items-center h-4 mt-2">
                             <div className="w-1.5 h-1.5 bg-brand rounded-full animate-bounce"></div>
                             <div className="w-1.5 h-1.5 bg-brand rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                             <div className="w-1.5 h-1.5 bg-brand rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></div>
                           </div>
                        )}
                        {loading && isLastMessage && msg.content !== "" && (
                          <span className="inline-block w-2 h-4 ml-1 bg-brand animate-pulse align-middle" />
                        )}
                      </div>
                      
                      {!loading && msg.content && (
                        <div className="flex gap-2 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => handleCopy(msg.content)} className="flex items-center gap-1 px-2 py-1 text-xs text-ink-muted hover:text-brand bg-surface border border-line rounded shadow-sm transition-colors" title="复制回答">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>复制
                          </button>
                          {isLastMessage && (
                            <button onClick={handleRegenerate} className="flex items-center gap-1 px-2 py-1 text-xs text-ink-muted hover:text-brand bg-surface border border-line rounded shadow-sm transition-colors" title="重新生成回答">
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>重新生成
                            </button>
                          )}
                          <button onClick={() => handleDownloadMarkdown(msg.content)} className="flex items-center gap-1 px-2 py-1 text-xs text-ink-muted hover:text-brand bg-surface border border-line rounded shadow-sm transition-colors" title="下载为 Markdown 文档">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>下载
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={bottomRef} className="h-4" />
          </div>
        </main>

        <footer className="p-4 shrink-0 pb-safe relative z-20">
          <div className="max-w-3xl mx-auto relative">
            
            <div className="absolute right-0 -top-28 flex flex-col gap-2">
              {showScrollButtons.top && (
                <button onClick={scrollToTop} className="p-2 bg-surface border border-line rounded-full shadow-lg text-ink-muted hover:text-brand transition-all animate-in fade-in zoom-in">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" /></svg>
                </button>
              )}
              {showScrollButtons.bottom && (
                <button onClick={scrollToBottom} className="p-2 bg-surface border border-line rounded-full shadow-lg text-ink-muted hover:text-brand transition-all animate-in fade-in zoom-in">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" /></svg>
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2 mb-2">
              {selectedImage && (
                <div className="relative group/img">
                  <img src={selectedImage} loading="lazy" alt="preview" className="h-20 w-auto rounded-lg object-cover border border-line cursor-pointer hover:opacity-80 transition-opacity" onClick={() => setIsImageModalOpen(true)} />
                  <button onClick={() => setSelectedImage(null)} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs shadow-md opacity-0 group-hover/img:opacity-100 transition-opacity">&times;</button>
                </div>
              )}
              {selectedFile && (
                <div className="relative flex items-center gap-3 p-3 bg-surface border border-line rounded-xl shadow-sm pr-10">
                  <div className="w-10 h-10 bg-brand-soft text-brand rounded-lg flex items-center justify-center">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-ink truncate max-w-[200px]">{selectedFile.name}</p>
                    <p className="text-xs text-ink-muted">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                  </div>
                  <button onClick={() => setSelectedFile(null)} className="absolute top-2 right-2 text-ink-subtle hover:text-red-500">&times;</button>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-2 bg-surface-muted p-2 rounded-2xl border border-line focus-within:border-brand/60 focus-within:ring-2 focus-within:ring-brand/25 transition-all shadow-sm">
              
              <div className="flex gap-2 px-2 pt-2 overflow-x-auto scrollbar-hide">
                {roles.map((role) => (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setSelectedRole(role.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
                      selectedRole === role.id
                        ? "bg-brand text-white shadow-sm shadow-brand/20"
                        : "bg-surface-hover text-ink-muted hover:text-ink"
                    }`}
                  >
                    {role.name}
                  </button>
                ))}
              </div>

              <div className="flex items-end gap-2">
                <button type="button" onClick={() => fileInputRef.current?.click()} className="p-3 text-ink-subtle hover:text-brand transition-colors shrink-0" title="上传图片 / PDF / Word / 文本">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
                </button>
                <input type="file" accept="image/*,.pdf,.docx,.txt,.md" ref={fileInputRef} onChange={handleFileSelect} className="hidden" />

                <textarea
                  onPaste={handlePaste}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onCompositionStart={() => { isComposingRef.current = true; }}
                  onCompositionEnd={() => { isComposingRef.current = false; }}
                  placeholder="给 AI 发送消息，或上传简历/文档让我帮你修改..."
                  className="w-full bg-transparent border-none outline-none resize-none py-3 px-2 max-h-32 text-base text-ink placeholder:text-ink-subtle"
                  rows={1}
                  style={{ minHeight: '44px' }}
                  disabled={loading || fetchingHistory}
                />

                {loading ? (
                  <button type="button" onClick={stopGeneration} className="p-3 bg-ink text-bg rounded-xl hover:opacity-90 transition-colors shrink-0 shadow-md" title="停止生成">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                ) : (
                  <button type="submit" disabled={(!input.trim() && !selectedImage && !selectedFile)} className="btn-shine p-3 bg-brand text-white rounded-xl hover:brightness-110 disabled:opacity-50 transition-all shrink-0 shadow-md shadow-brand/25">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
                  </button>
                )}
              </div>
            </form>
          </div>
        </footer>

        {userQuestions.length > 0 && (
          <div className="hidden lg:flex fixed right-0 top-1/2 -translate-y-1/2 z-50 group items-center h-[50vh]">
            <div className="w-3 h-16 glass border border-r-0 border-line rounded-l-lg shadow-sm flex items-center justify-center cursor-pointer text-ink-subtle hover:bg-surface-hover transition-all">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            </div>
            <div className="absolute right-full mr-0 top-0 w-64 glass border border-line shadow-xl rounded-l-xl h-full overflow-y-auto p-4 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 translate-x-4 group-hover:translate-x-0">
              <h4 className="text-[11px] font-bold text-ink-subtle uppercase tracking-[0.16em] mb-4">对话大纲</h4>
              <div className="space-y-2">
                {userQuestions.map((q, i) => (
                  <button key={i} onClick={() => scrollToMessage(i)} className="text-left w-full text-sm text-ink-muted hover:text-brand hover:bg-surface-hover px-3 py-2 rounded-lg transition-colors truncate" title={q.content.replace(/!\[.*?\]\(.*?\)/g, '[图片]')}>
                    {q.content.replace(/!\[.*?\]\(.*?\)/g, '[图片]').slice(0, 50) || "图片消息"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

      </div>

      {isImageModalOpen && selectedImage && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setIsImageModalOpen(false)}>
          <img src={selectedImage} alt="Full size" className="max-w-full max-h-full object-contain rounded-lg shadow-2xl animate-in zoom-in-95" onClick={(e) => e.stopPropagation()} />
          <button onClick={() => setIsImageModalOpen(false)} className="absolute top-6 right-6 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 p-2 rounded-full backdrop-blur-md transition-all">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
      )}

    </div>
  );
}