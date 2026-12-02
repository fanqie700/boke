/*
 * @Description: 生成代码的静态校验与自愈循环
 * @Author: didan
 * @Date: 2026-12-02 20:20:00
 * @LastEditTime: 2026-12-02 17:03:40
 * @LastEditors: didan
 */
import type { GeneratedFile } from "@/types/agent";

export interface ValidationIssue {
  file: string;
  level: "error" | "warn";
  message: string;
  hint: string;
}

const FORBIDDEN_PACKAGES = [
    "lucide-react",
    "axios",
    "framer-motion",
    "react-router-dom",
    "lodash",
    "dayjs",
    "moment",
    "classnames",
    "clsx",
    "@mui/material",
    "antd",
    "styled-components",
];

export function cleanRelPath(path: string): string {
    return path.trim().replace(/^\.\//, "").replace(/\\/g, "/").replace(/^\//, "");
}

function findCssFile(target: string, files: GeneratedFile[]): GeneratedFile | undefined {
    const normalized = cleanRelPath(target);
    const withExt = /\.css$/.test(normalized) ? normalized : `${normalized}.css`;
    return files.find((f) => cleanRelPath(f.path) === withExt);
}

function dirOf(path: string): string {
    const idx = path.lastIndexOf("/");
    return idx === -1 ? "" : path.slice(0, idx);
}

function resolveRelative(fromFile: string, importPath: string): string | null {
    if (!importPath.startsWith(".")) return null;
    const baseDir = dirOf(cleanRelPath(fromFile));
    const raw = `${baseDir}/${importPath}`;
    const parts: string[] = [];
    for (const seg of raw.split("/")) {
        if (seg === "." || seg === "") continue;
        if (seg === "..") {
            parts.pop();
            continue;
        }
        parts.push(seg);
    }
    return parts.join("/");
}

function findMatchingFile(
    target: string,
    files: GeneratedFile[]
): GeneratedFile | undefined {
    const normalized = cleanRelPath(target);
    const exts = ["", ".tsx", ".ts", ".jsx", ".js", "/index.tsx", "/index.ts"];
    for (const ext of exts) {
        const candidate = cleanRelPath(`${normalized}${ext}`);
        const hit = files.find((f) => cleanRelPath(f.path) === candidate);
        if (hit) return hit;
    }
    return undefined;
}

export function validateFiles(files: GeneratedFile[]): ValidationIssue[] {
    const issues: ValidationIssue[] = [];

    if (files.length === 0) {
        issues.push({
            file: "-",
            level: "error",
            message: "没有生成任何文件",
            hint: "必须生成 src/App.tsx 作为根组件",
        });
        return issues;
    }

    const appFile = files.find(
        (f) => cleanRelPath(f.path).replace(/\/$/, "") === "src/App.tsx"
    );
    if (!appFile) {
        issues.push({
            file: "src/App.tsx",
            level: "error",
            message: "缺少 src/App.tsx 根组件",
            hint: "必须提供 src/App.tsx 并且 export default App",
        });
    } else if (!/export\s+default/.test(appFile.content)) {
        issues.push({
            file: "src/App.tsx",
            level: "error",
            message: "src/App.tsx 没有 export default",
            hint: "根组件必须写成 export default function App() { ... }",
        });
    }

    if (appFile && /ReactDOM\.createRoot/.test(appFile.content)) {
        issues.push({
            file: "src/App.tsx",
            level: "error",
            message: "App.tsx 里调用了 ReactDOM.createRoot",
            hint: "入口由系统自动生成，App.tsx 里不要调用 createRoot，否则会重复渲染",
        });
    }

    for (const f of files) {
        const rel = cleanRelPath(f.path);
        const content = f.content;

        const braceOpen = (content.match(/{/g) || []).length;
        const braceClose = (content.match(/}/g) || []).length;
        if (braceOpen !== braceClose) {
            issues.push({
                file: rel,
                level: "error",
                message: `大括号不匹配（{ ${braceOpen} 个，} ${braceClose} 个）`,
                hint: "检查函数体、对象字面量、JSX 表达式是否闭合完整",
            });
        }

        if (rel.endsWith(".tsx") || rel.endsWith(".jsx")) {
            const tagOpen = (content.match(/<(\w+)[\s>]/g) || []).length;
            const tagClose = (content.match(/<\/\w+>|<\/>/g) || []).length;
            const selfClose = (content.match(/\/>/g) || []).length;
            if (tagClose + selfClose < tagOpen / 2 && tagOpen > 4) {
                issues.push({
                    file: rel,
                    level: "warn",
                    message: "JSX 标签可能未闭合",
                    hint: "逐一检查每个 <div> / <span> 等都有对应闭合标签",
                });
            }
        }

        const importRe = /import\s+[^"']*?from\s+["']([^"']+)["']/g;
        let m;
        while ((m = importRe.exec(content)) !== null) {
            const src = m[1];

            const pkgName = src.startsWith("@")
                ? src.split("/").slice(0, 2).join("/")
                : src.split("/")[0];

            if (!src.startsWith(".") && !src.startsWith("/")) {
                const isReact = pkgName === "react" || pkgName === "react-dom" || pkgName.startsWith("react-dom/");
                if (!isReact && FORBIDDEN_PACKAGES.some((p) => src.startsWith(p))) {
                    issues.push({
                        file: rel,
                        level: "error",
                        message: `使用了禁止的第三方库 "${src}"`,
                        hint: "沙箱里无法安装这些库，改用 React 内置 API + Tailwind，图标用内联 SVG 或 emoji",
                    });
                }
                continue;
            }

            const resolved = src.startsWith(".") ? resolveRelative(rel, src) : cleanRelPath(src);
            if (!resolved) continue;

            const isCss = src.endsWith(".css");
            if (isCss) {
                const cssFile = findCssFile(resolved, files);
                if (!cssFile) {
                    issues.push({
                        file: rel,
                        level: "error",
                        message: `引用了不存在的样式文件 "${src}"`,
                        hint: "要么创建该 css 文件，要么删掉这条 import（改用 Tailwind 类）",
                    });
                }
                continue;
            }

            const target = findMatchingFile(resolved, files);
            if (!target) {
                issues.push({
                    file: rel,
                    level: "error",
                    message: `import "${src}" 找不到对应文件`,
                  hint: "该文件没有生成，请补充生成这个文件，或改成引用已存在的文件",
                });
            }
        }

        const namedImportRe = /import\s*{([^}]+)}\s*from\s*["']([^"']+)["']/g;
        while ((m = namedImportRe.exec(content)) !== null) {
            const symbols = m[1].split(",").map((s) => s.trim().split(/\s+as\s+/)[0].trim()).filter(Boolean);
            const src = m[2];
            if (!src.startsWith(".") && !src.startsWith("/")) continue;
            const resolved = src.startsWith(".") ? resolveRelative(rel, src) : cleanRelPath(src);
            if (!resolved) continue;
            const target = findMatchingFile(resolved, files);
            if (!target) continue;

            for (const sym of symbols) {
                if (sym === "default") continue;
                const exportRe = new RegExp(
                    `export\\s+(?:(?:async\\s+)?(?:function|const|let|var|class|interface|type|enum)\\s+${sym}\\b|{${sym}\\b)`,
                    "m"
                );
                if (exportRe.test(target.content)) continue;

                const exportListRe = new RegExp(
                    `export\\s*{[^}]*\\b${sym}\\b[^}]*}`,
                    "m"
                );
                if (exportListRe.test(target.content)) continue;

                issues.push({
                    file: rel,
                    level: "error",
                    message: `从 "${src}" 导入的 ${sym} 没有被导出`,
                    hint: `在 ${target.path} 里补上 export ${sym}，或者修正导入名称`,
                });
            }
        }

        const sideEffectRe = /import\s*["']([^"']+)["']/g;
        while ((m = sideEffectRe.exec(content)) !== null) {
            const src = m[1];
            if (!src.startsWith(".") && !src.startsWith("/")) continue;
            const resolved = src.startsWith(".") ? resolveRelative(rel, src) : cleanRelPath(src);
            if (!resolved) continue;

            const isCss = src.endsWith(".css");
            const exists = isCss
                ? findCssFile(resolved, files)
                : findMatchingFile(resolved, files);
            if (!exists) {
                issues.push({
                    file: rel,
                    level: "error",
                    message: isCss
                        ? `引用了不存在的样式文件 "${src}"`
                        : `import "${src}" 找不到对应文件`,
                    hint: isCss
                        ? "要么创建该 css 文件，要么删掉这条 import（改用 Tailwind 类）"
                        : "该文件没有生成，请补充生成这个文件，或改成引用已存在的文件",
                });
            }
        }
    }

    const appImportsCss = appFile && /import\s+["'][^"']+\.css["']/.test(appFile.content);
    if (!appImportsCss) {
        const hasCss = files.some((f) => cleanRelPath(f.path).endsWith(".css"));
        if (hasCss) {
            issues.push({
                file: "src/App.tsx",
                level: "warn",
                message: "项目里有 css 文件，但 App.tsx 没有 import 它",
                hint: "在 App.tsx 顶部添加 import \"./styles.css\"（按实际文件名）",
            });
        }
    }

    const tailwindUsed = files.some((f) =>
        /\.(tsx|jsx)$/.test(cleanRelPath(f.path)) &&
        /className=["'][^"']*(flex|grid|p-|px-|py-|m-|w-|h-|text-|bg-|rounded|border|shadow|gap-)/.test(f.content)
    );
    const outgoingLinks = files.some((f) => /https?:\/\/[^"' )]+\.(jpg|jpeg|png|webp|gif)/.test(f.content));
    if (outgoingLinks && !tailwindUsed) {
        issues.push({
            file: "src/App.tsx",
            level: "warn",
            message: "引用了外部图片链接且未使用 Tailwind",
            hint: "外链图片在沙箱里可能加载失败，改用 CSS 渐变 + emoji 占位",
        });
    }

    return issues;
}

export function hasErrors(issues: ValidationIssue[]): boolean {
    return issues.some((i) => i.level === "error");
}

export function formatIssuesForModel(issues: ValidationIssue[]): string {
    const list = issues
        .filter((i) => i.level === "error")
        .map((i, idx) => `${idx + 1}. [${i.file}] ${i.message}\n   修复建议：${i.hint}`)
        .join("\n");
    return `你上一次生成的代码存在以下**必须修复**的问题，请逐一修正后再输出完整文件：

${list}

要求：
- 只输出被修改的文件（完整内容，不要 diff）。
- 必须修复上述全部 error 级问题。
- 不要引入新的第三方依赖。`;
}