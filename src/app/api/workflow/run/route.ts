import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { chat, ModelError, defaultCodeModel } from "@/lib/providers/client";
import { getTemplate, isTemplateId, findStep, prevSteps, stepIndexOf } from "@/lib/workflow";
import type { Framework } from "@/types/agent";

const VALID_FRAMEWORKS: Framework[] = ["react-vite", "nextjs", "vue-vite"];

function errorResponse(message: string, status = 400, details?: string) {
    return NextResponse.json({ error: message, details }, { status });
}

export async function POST(req: NextRequest) {
    let body: {
        runId?: string;
        step?: string;
        clientId?: string;
        prompt?: string;
        template?: string;
        framework?: string;
        model?: string;
        editedOutput?: string;
    };
    try {
        body = await req.json();
    } catch {
        return errorResponse("请求体不是合法的 JSON");
    }

    const session = await auth();
    const userId = session?.user?.id ?? null;
    const clientId = body.clientId?.trim() || null;

    if (!userId && !clientId) {
        return errorResponse("缺少身份标识，请刷新页面后重试");
    }

    const ownerFilter = userId ? { userId } : { clientId, userId: null };

    let run = body.runId
        ? await prisma.workflowRun.findFirst({
              where: { id: body.runId, ...ownerFilter },
              include: { steps: { orderBy: { order: "asc" } } },
          })
        : null;

    if (body.runId && !run) {
        return errorResponse("工作流不存在或无权访问", 404);
    }

    const templateId = run ? run.template : (body.template || "").trim();

    if (!run && !templateId) {
        return errorResponse("缺少工作流模板");
    }
    if (!run && !isTemplateId(templateId)) {
        return errorResponse(`未知的工作流模板：${templateId}`);
    }

    const template = getTemplate(templateId);

    const rawStep = (body.step || "").trim();
    const stepKey = rawStep === "" ? template.steps[0].key : rawStep;

    const def = findStep(template, stepKey);
    if (!def) {
        return errorResponse(`模板「${template.name}」中不存在步骤：${stepKey}`);
    }

    if (!run) {
        const prompt = (body.prompt || "").trim();
        if (!prompt) return errorResponse("输入内容不能为空");
        if (prompt.length > 20000) return errorResponse("输入内容过长（上限 20000 字）");

        const framework = (body.framework || "react-vite") as Framework;
        if (template.supportsFramework && !VALID_FRAMEWORKS.includes(framework)) {
            return errorResponse(`不支持的技术栈：${body.framework}`);
        }

        const model = (body.model || "").trim() || defaultCodeModel().id;

        run = await prisma.workflowRun.create({
            data: {
                prompt,
                template: template.id,
                framework: template.supportsFramework ? framework : "react-vite",
                model,
                title: prompt.slice(0, 24),
                userId,
                clientId: userId ? null : clientId,
                status: "running",
                steps: {
                    create: template.steps.map((s, i) => ({
                        key: s.key,
                        order: i,
                        title: s.title,
                        status: "pending",
                    })),
                },
            },
            include: { steps: { orderBy: { order: "asc" } } },
        });
    } else {
        const expectedKeys = template.steps.map((s) => s.key);
        const existingKeys = run.steps.map((s) => s.key);
        const mismatch =
            expectedKeys.length !== existingKeys.length ||
            expectedKeys.some((k, i) => existingKeys[i] !== k);

        if (mismatch) {
            return errorResponse("工作流的步骤结构与模板不一致，请重新创建", 409);
        }
    }

    const stepRow = run.steps.find((s) => s.key === stepKey)!;

    if (stepRow.status === "running") {
        return errorResponse("该步骤正在执行中，请勿重复触发", 409);
    }

    const prevs = prevSteps(template, stepKey);
    for (const p of prevs) {
        const row = run.steps.find((s) => s.key === p.key);
        if (!(row?.output || "").trim()) {
            return errorResponse(`请先完成「${p.title}」步骤`);
        }
    }

    const editedOutput = body.editedOutput;

    if (stepRow.status === "done" || stepRow.status === "edited") {
        if (typeof editedOutput === "string" && editedOutput !== stepRow.output) {
            run = await prisma.workflowRun.update({
                where: { id: run.id },
                data: {
                    steps: {
                        update: {
                            where: { runId_key: { runId: run.id, key: stepKey } },
                            data: { output: editedOutput, userEdited: true, status: "edited" },
                        },
                    },
                },
                include: { steps: { orderBy: { order: "asc" } } },
            });
            return NextResponse.json({ run, skipped: true });
        }
        return NextResponse.json({ run, skipped: true });
    }

    const prev: Record<string, string> = {};
    for (const p of prevs) {
        const row = run.steps.find((s) => s.key === p.key);
        prev[p.key] = row?.output || "";
    }

    const ctx = {
        input: run.prompt,
        prev,
        framework: run.framework as Framework,
    };

    const promptText = def.buildPrompt(ctx);
    const temperature = def.temperature ?? 0.6;

    await prisma.workflowRun.update({
        where: { id: run.id },
        data: {
            status: "running",
            steps: {
                update: {
                    where: { runId_key: { runId: run.id, key: stepKey } },
                    data: { status: "running", input: promptText, error: null, startedAt: new Date() },
                },
            },
        },
    });

    try {
        const result = await chat(
            run.model,
            [
                { role: "system", content: def.system },
                { role: "user", content: promptText },
            ],
            { temperature }
        );

        const output = typeof result.text === "string" ? result.text.trim() : "";
        if (!output) {
            throw new ModelError(502, "模型返回为空，请稍后重试");
        }

        const updated = await prisma.workflowRun.update({
            where: { id: run.id },
            data: {
                steps: {
                    update: {
                        where: { runId_key: { runId: run.id, key: stepKey } },
                        data: {
                            status: "done",
                            output,
                            finishedAt: new Date(),
                            error: null,
                        },
                    },
                },
            },
            include: { steps: { orderBy: { order: "asc" } } },
        });

        const allDone = updated.steps.every((s) => s.status === "done" || s.status === "edited");
        const idx = stepIndexOf(template, stepKey);
        const isLast = idx === template.steps.length - 1;

        if (allDone || isLast) {
            await prisma.workflowRun.update({
                where: { id: run.id },
                data: { status: "done" },
            });
        }

        return NextResponse.json({
            run: { ...updated, status: allDone || isLast ? "done" : "running" },
        });
    } catch (err) {
        const message = err instanceof ModelError ? err.message : "步骤执行失败";
        const details = err instanceof ModelError ? err.details : String(err);

        await prisma.workflowRun.update({
            where: { id: run.id },
            data: {
                steps: {
                    update: {
                        where: { runId_key: { runId: run.id, key: stepKey } },
                        data: {
                            status: "error",
                            error: message,
                            finishedAt: new Date(),
                        },
                    },
                },
            },
        });

        return errorResponse(message, err instanceof ModelError ? err.status : 500, details);
    }
}
