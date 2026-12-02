import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { chat, ModelError, defaultCodeModel } from "@/lib/providers/client";
import { STEP_MAP, STEPS, isStepKey, type StepKey } from "@/lib/workflow";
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

    const rawStep = (body.step || "").trim();
    const stepKey: StepKey = rawStep === "" ? "analyze" : (rawStep as StepKey);
    if (!isStepKey(stepKey)) {
        return errorResponse(`未知的步骤：${rawStep}`);
    }

    const def = STEP_MAP.get(stepKey)!;

    let run = body.runId
        ? await prisma.workflowRun.findFirst({
              where: { id: body.runId, ...(userId ? { userId } : { clientId, userId: null }) },
              include: { steps: true },
          })
        : null;

    if (body.runId && !run) {
        return errorResponse("工作流不存在或无权访问", 404);
    }

    if (!run) {
        const prompt = (body.prompt || "").trim();
        if (!prompt) return errorResponse("需求描述不能为空");
        if (prompt.length > 2000) return errorResponse("需求描述过长（上限 2000 字）");

        const framework = (body.framework || "react-vite") as Framework;
        if (!VALID_FRAMEWORKS.includes(framework)) {
            return errorResponse(`不支持的技术栈：${body.framework}`);
        }

        const model = (body.model || "").trim() || defaultCodeModel().id;

        run = await prisma.workflowRun.create({
            data: {
                prompt,
                framework,
                model,
                title: prompt.slice(0, 24),
                userId,
                clientId: userId ? null : clientId,
                status: "running",
                steps: {
                    create: STEPS.map((s, i) => ({
                        key: s.key,
                        order: i,
                        title: s.title,
                        status: "pending",
                    })),
                },
            },
            include: { steps: true },
        });
    }

    const stepRow = run.steps.find((s) => s.key === stepKey);
    if (!stepRow) {
        return errorResponse(`工作流中找不到步骤：${stepKey}`, 404);
    }

    if (stepRow.status === "running") {
        return errorResponse("该步骤正在执行中，请勿重复触发", 409);
    }

    const analyzeRow = run.steps.find((s) => s.key === "analyze");
    const designRow = run.steps.find((s) => s.key === "design");

    if (stepKey !== "analyze" && !(analyzeRow?.output || "").trim()) {
        return errorResponse("请先完成「需求分析」步骤");
    }
    if (stepKey === "code" && !(designRow?.output || "").trim()) {
        return errorResponse("请先完成「技术方案」步骤");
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
                include: { steps: true },
            });
            return NextResponse.json({ run, skipped: true });
        }
        return NextResponse.json({ run, skipped: true });
    }

    await prisma.workflowRun.update({
        where: { id: run.id },
        data: {
            status: "running",
            steps: {
                update: {
                    where: { runId_key: { runId: run.id, key: stepKey } },
                    data: { status: "running", error: null, startedAt: new Date() },
                },
            },
        },
    });

    try {
        const ctx = {
            prompt: run.prompt,
            framework: run.framework as Framework,
            analyze: analyzeRow?.output || "",
            design: designRow?.output || "",
        };

        if (stepKey === "design" && analyzeRow?.userEdited && ctx.analyze) {
            ctx.analyze = analyzeRow.output;
        }

        const result = await chat(
            run.model,
            [
                { role: "system", content: def.system },
                { role: "user", content: def.buildPrompt(ctx) },
            ],
            { temperature: stepKey === "code" ? 0.3 : 0.6 }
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
            include: { steps: true },
        });

        const allDone = updated.steps.every((s) => s.status === "done" || s.status === "edited");
        if (allDone) {
            await prisma.workflowRun.update({
                where: { id: run.id },
                data: { status: "done" },
            });
        }

        return NextResponse.json({ run: { ...updated, status: allDone ? "done" : "running" } });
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
