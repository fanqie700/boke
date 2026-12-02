/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 17:43:18
 * @LastEditTime: 2026-12-02 17:48:18
 * @LastEditors: didan
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { buildSystemPrompt } from "@/lib/prompts";
import { validateFiles, hasErrors, formatIssuesForModel } from "@/lib/validate";
import { MODELS } from "@/lib/providers/registry";
import { chat, ModelError } from "@/lib/providers/client";
import type { ChatMessage } from "@/lib/providers/client";
import type { Framework, GeneratedFile } from "@/types/agent";

const fileSchema = z.object({ path: z.string(), content: z.string() });

class HttpError extends Error {
  status: number;
  details?: string;
  constructor(status: number, message: string, details?: string) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const maxDuration = 120;

const bodySchema = z.object({
  requirement: z.string().min(1),
  framework: z.enum(["react-vite", "nextjs", "vue-vite"]),
  imageDataUrl: z.string().optional(),
  existingFiles: z.array(fileSchema).optional(),
  model: z.string().optional(),
  selfHeal: z.boolean().optional(),
});

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "参数不合法", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { requirement, framework, imageDataUrl, existingFiles, model: reqModel, selfHeal } = parsed.data;

  const authSession = await auth();
  if (!authSession?.user?.id) {
    return NextResponse.json({ error: "代码生成需要登录后使用" }, { status: 403 });
  }

  const apiKey = process.env.VISION_API_KEY;
  const baseURL = process.env.VISION_BASE_URL;
  const model = reqModel || process.env.CODE_MODEL || "glm-4-flash";
  const isCrossVendor = MODELS.some((m) => m.id === model && m.provider !== "zhipu");

  if ((!apiKey || !baseURL) && !isCrossVendor) {
    return NextResponse.json(
      { error: "服务端缺少 VISION_API_KEY / VISION_BASE_URL" },
      { status: 500 }
    );
  }

  const isIterate = Array.isArray(existingFiles) && existingFiles.length > 0;

  let systemPrompt = buildSystemPrompt(framework as Framework);
  if (isIterate) {
    systemPrompt += `\n\n**本次是增量修改！** 用户给出了已有项目代码和修改指令。
你需要：
1. 只修改与指令相关的文件，其他文件保持不变。
2. 仍然只输出你修改过或新增的文件（完整的文件内容，不要只给 diff）。
3. 不要输出未修改的文件，以节省 token。`;
  }

  let userText = requirement;
  if (isIterate) {
    const contextStr = existingFiles!
      .map((f) => `<file path="${f.path}">\n${f.content}\n</file>`)
      .join("\n\n");
    userText = `【当前项目代码】\n${contextStr}\n\n【修改指令】\n${requirement}`;
  }

  // 构造用户消息：文本 + 可选图片
  const userContent: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [{ type: "text", text: userText }];

  if (imageDataUrl) {
    userContent.push({
      type: "image_url",
      image_url: { url: imageDataUrl },
    });
  }

  const crossProvider = MODELS.find((m) => m.id === model && m.provider !== "zhipu");

  async function callModel(messages: ChatMessage[]): Promise<string> {
    if (crossProvider) {
      try {
        const r = await chat(
          crossProvider.id,
          messages,
          { maxTokens: 8192, temperature: 0.7 }
        );
        return r.text;
      } catch (e) {
        const err = e as ModelError;
        throw new HttpError(err.status || 502, err.message, err.details);
      }
    }

    const res = await fetch(`${baseURL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.7,
        max_tokens: 8192,
        reasoning_effort: "low",
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let errDetail = errText;
      try {
        const errObj = JSON.parse(errText);
        errDetail = errObj.error?.message || errText;
      } catch {
        // 保留原文
      }
      throw new HttpError(502, "模型调用失败", errDetail);
    }

    const data = await res.json();
    const choice = data?.choices?.[0];
    const message = choice?.message;
    const content: string = typeof message?.content === "string" ? message.content : "";
    const reasoning: string = typeof message?.reasoning_content === "string" ? message.reasoning_content : "";

    const text = content.trim() ? content : reasoning;

    if (!text.trim()) {
      throw new HttpError(
        502,
        "模型没有返回内容",
        `finish_reason=${choice?.finish_reason ?? "unknown"}，可能是思考过度耗尽 max_tokens，请调低 reasoning_effort 或改用更快的模型`
      );
    }

    if (choice?.finish_reason === "length" && !content.includes("</file>")) {
      throw new HttpError(502, "模型输出被截断（长度超出上限），请换个更简单的需求或降低复杂度重试");
    }

    return text;
  }

  // ====== 核心解析逻辑（加入容错） ======
  function parseFiles(text: string): GeneratedFile[] {
    const out: GeneratedFile[] = [];
    const fileRegex = /<file\s+path=["']([^"']+)["']>([\s\S]*?)(?:<\/file>|(?=<file\s+path=|$))/g;
    let match;
    while ((match = fileRegex.exec(text)) !== null) {
      let content = match[2].trim();
      if (content.endsWith("</file>")) {
        content = content.slice(0, -7).trim();
      }
      if (!content) continue;
      out.push({ path: match[1].trim(), content });
    }
    return out;
  }

  function mergeNew(prev: GeneratedFile[], next: GeneratedFile[]): GeneratedFile[] {
    const map = new Map(prev.map((f) => [f.path.replace(/^\.\//, ""), f.content]));
    for (const f of next) {
      map.set(f.path.replace(/^\.\//, ""), f.content);
    }
    return Array.from(map.entries()).map(([path, content]) => ({ path, content }));
  }

  const maxRounds = selfHeal === false ? 1 : 3;
  const roundLogs: { round: number; errors: number; warns: number }[] = [];
  let files: GeneratedFile[] = [];
  let lastIssues: ReturnType<typeof validateFiles> = [];

  try {
    let conversation: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userContent },
    ];

    for (let round = 0; round < maxRounds; round++) {
      const text = await callModel(conversation);
      const parsedFiles = parseFiles(text);

      if (parsedFiles.length === 0) {
        if (round === 0) {
          throw new HttpError(
            502,
            "未能从模型返回中提取到文件，模型可能没有按 XML 格式输出",
            text.slice(0, 800)
          );
        }
        break;
      }

      files = round === 0 && !isIterate ? parsedFiles : mergeNew(files, parsedFiles);

      lastIssues = validateFiles(files);
      const errCount = lastIssues.filter((i) => i.level === "error").length;
      const warnCount = lastIssues.filter((i) => i.level === "warn").length;
      roundLogs.push({ round: round + 1, errors: errCount, warns: warnCount });

      if (!hasErrors(lastIssues)) break;
      if (round === maxRounds - 1) break;

      conversation = [
        { role: "system", content: systemPrompt },
        { role: "user", content: `${userText}\n\n【你上一次的输出】\n${text}` },
        { role: "assistant", content: text },
        { role: "user", content: formatIssuesForModel(lastIssues) },
      ];
    }
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json(
        { error: err.message, details: err.details },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "调用模型时网络异常", details: String(err) },
      { status: 502 }
    );
  }

  const remainingErrors = lastIssues.filter((i) => i.level === "error");
  const warnings = lastIssues.filter((i) => i.level === "warn");
  const fixRounds = roundLogs.length - 1;

  return NextResponse.json({
    files,
    notes:
      remainingErrors.length === 0
        ? `成功生成 ${files.length} 个文件${fixRounds > 0 ? `（自检修复 ${fixRounds} 轮）` : ""}`
        : `生成 ${files.length} 个文件，仍有 ${remainingErrors.length} 处问题未修复`,
    rounds: roundLogs,
    issues: lastIssues,
    warnings: warnings.map((w) => `${w.file}: ${w.message}`),
  });
}