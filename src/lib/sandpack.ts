import type { Framework, GeneratedFile } from "@/types/agent";
import type { SandpackFiles } from "@codesandbox/sandpack-react";

const ROOT_CONFIG_FILES = [
  "package.json",
  "package-lock.json",
  "vite.config.ts",
  "vite.config.js",
  "tsconfig.json",
  "tsconfig.node.json",
  "index.html",
  "README.md",
];

function cleanPath(path: string): string {
  return path.trim().replace(/^\.\//, "").replace(/\\/g, "/").replace(/^\//, "");
}

function isRootConfigFile(path: string): boolean {
  return ROOT_CONFIG_FILES.includes(path.split("/").pop() || "");
}

function normalizePath(path: string): string {
  let p = cleanPath(path);
  if (!p.includes("/")) {
    p = `src/${p}`;
  }
  return "/" + p;
}

function toComponentName(path: string): string {
  const base = path.split("/").pop() || "Generated";
  const name = base.replace(/\.[^.]*$/, "");
  return name.replace(/[^a-zA-Z0-9_]/g, "") || "Generated";
}

function isCssFile(path: string): boolean {
  return /\.css$/.test(path);
}

function isAppFile(path: string): boolean {
  return /^(App|Index)$/.test(toComponentName(path)) && !isCssFile(path);
}

export function buildSandpackFiles(
  framework: Framework,
  files: GeneratedFile[]
): SandpackFiles {
  const result: SandpackFiles = {};

  for (const f of files) {
    const rel = cleanPath(f.path);
    if (isRootConfigFile(rel)) continue;
    const abs = normalizePath(rel);
    result[abs] = { code: f.content };
  }

  const paths = Object.keys(result);

  const appPath =
    paths.find((p) => toComponentName(p) === "App") ||
    paths.find((p) => toComponentName(p) === "Index" && !/index\.(tsx|jsx)$/.test(p)) ||
    paths[0];

  const declaredEntry = paths.find((p) => /\/src\/(index|main)\.(tsx|jsx|ts|js)$/.test(p));

  if (!declaredEntry && appPath) {
    result["/src/index.tsx"] = {
      code: `import React from "react";
import ReactDOM from "react-dom/client";
import App from "${appPath.replace("/src/", "./")}";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);`,
    };
  }

  result["/index.html"] = {
    code: `<!DOCTYPE html>
<html lang="zh">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <script src="https://cdn.tailwindcss.com"></script>
    <title>Preview</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`,
    hidden: true,
  };

  return result;
}

export function getEntryFile(framework: Framework, files: GeneratedFile[]): string {
  const built = buildSandpackFiles(framework, files);
  const paths = Object.keys(built);

  const entry = paths.find((p) => {
    if (!/^\/src\/(index|main)\.(tsx|jsx|ts|js)$/.test(p)) return false;
    const file = built[p];
    const code = typeof file === "string" ? file : file.code;
    return code.includes("ReactDOM");
  });
  if (entry) return entry;

  const app = paths.find((p) => toComponentName(p) === "App");
  if (app) return app;

  return paths.find((p) => !isRootConfigFile(cleanPath(p)) && !isCssFile(p) && p !== "/index.html") || "/src/App.tsx";
}

export function mergeFiles(
  prev: GeneratedFile[],
  next: GeneratedFile[]
): GeneratedFile[] {
  const map = new Map(prev.map((f) => [normalizeRel(f.path), f.content]));
  for (const f of next) {
    map.set(normalizeRel(f.path), f.content);
  }
  return Array.from(map.entries()).map(([path, content]) => ({ path, content }));
}

function normalizeRel(path: string): string {
  return path.trim().replace(/^\.\//, "").replace(/\\/g, "/");
}

export function filesToContext(files: GeneratedFile[], maxChars = 12000): string {
  let out = "";
  for (const f of files) {
    const block = `<file path="${f.path}">\n${f.content}\n</file>\n\n`;
    if (out.length + block.length > maxChars) {
      out += `<file path="${f.path}">\n/* 由于上下文长度限制，此文件内容已省略，请基于文件名合理推断 */\n</file>\n\n`;
      continue;
    }
    out += block;
  }
  return out.trim();
}

export function isAppEntry(path: string): boolean {
  return isAppFile(path);
}
export function parseGeneratedFiles(text: string): GeneratedFile[] {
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
