/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-12-03 19:31:53
 * @LastEditTime: 2026-12-03 19:37:26
 * @LastEditors: didan
 */
"use client";

import { memo, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

const extractText = (nodes: unknown): string => {
  if (typeof nodes === "string") return nodes;
  if (typeof nodes === "number") return String(nodes);
  if (Array.isArray(nodes)) return nodes.map(extractText).join("");
  if (nodes && typeof nodes === "object" && "props" in nodes) {
    const props = (nodes as { props?: { children?: unknown } }).props;
    if (props && "children" in props) return extractText(props.children);
  }
  return "";
};

const CodeBlock = memo(({ language, children }: { language: string; children: ReactNode }) => {
  const [copied, setCopied] = useState(false);
  const codeString = extractText(children);

  const handleCopy = () => {
    navigator.clipboard.writeText(codeString);
    setCopied(true);
    toast.success("代码已复制");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative rounded-xl overflow-hidden my-4 border border-line bg-[#1e1e1e] shadow-lg shadow-black/20">
      <div className="flex items-center justify-between px-3 py-1.5 bg-black/30 text-[11px] text-white/50">
        <span className="font-mono lowercase">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/10 hover:text-white/80 transition-colors"
          aria-label="复制代码"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? "已复制" : "复制"}
        </button>
      </div>
      <div className="overflow-x-auto text-[13px] leading-relaxed text-white/90 [&_code]:font-mono [&_pre]:p-3 [&_pre]:m-0">
        {children}
      </div>
    </div>
  );
});
CodeBlock.displayName = "CodeBlock";

export interface MarkdownRenderProps {
  content: string;
  isUser?: boolean;
}

const MarkdownContent = memo(({ content, isUser }: MarkdownRenderProps) => (
  <ReactMarkdown
    remarkPlugins={[remarkGfm]}
    rehypePlugins={[rehypeHighlight]}
    components={{
      pre({ children }) {
        return <>{children}</>;
      },
      code({ className, children, ...props }) {
        const match = /language-(\w+)/.exec(className || "");
        const isBlock = className?.includes("language-") || String(children).includes("\n");
        if (isBlock) {
          return <CodeBlock language={match ? match[1] : "text"}>{children}</CodeBlock>;
        }
        return (
          <code
            className={`px-1.5 py-0.5 rounded text-sm font-mono ${isUser ? "bg-blue-700 text-blue-100" : "bg-brand-soft text-brand-soft-text"}`}
            {...props}
          >
            {children}
          </code>
        );
      },
    }}
  >
    {content}
  </ReactMarkdown>
));
MarkdownContent.displayName = "MarkdownContent";

const splitBlocks = (content: string): string[] => {
  const parts = content.split(/(\n\n+)/);
  const blocks: string[] = [];
  let current = "";
  let inCodeFence = false;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i % 2 === 0) {
      current += part;
      const fences = (part.match(/```/g) || []).length;
      if (fences % 2 === 1) inCodeFence = !inCodeFence;
    } else {
      if (inCodeFence) {
        current += part;
      } else {
        if (current) blocks.push(current);
        current = "";
      }
    }
  }
  if (current) blocks.push(current);
  return blocks;
};

const MarkdownRender = memo(({ content, isUser }: MarkdownRenderProps) => {
  const blocks = splitBlocks(content);
  if (blocks.length <= 1) {
    return <MarkdownContent content={content} isUser={isUser} />;
  }
  return (
    <>
      {blocks.map((block, i) => (
        <MarkdownContent key={i} content={block} isUser={isUser} />
      ))}
    </>
  );
});
MarkdownRender.displayName = "MarkdownRender";

export default MarkdownRender;