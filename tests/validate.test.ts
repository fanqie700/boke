import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cleanRelPath,
  formatIssuesForModel,
  hasErrors,
  validateFiles,
  type ValidationIssue,
} from "../src/lib/validate";
import type { GeneratedFile } from "../src/types/agent";

function file(path: string, content = ""): GeneratedFile {
  return { path, content };
}

const validApp = [
  'import "./styles.css";',
  'import { Card } from "./components/Card";',
  "export default function App() {",
  '  return <div className="flex p-4"><Card /></div>;',
  "}",
].join("\n");

describe("cleanRelPath", () => {
  it("去掉首尾空白", () => {
    assert.equal(cleanRelPath("  src/App.tsx  "), "src/App.tsx");
  });

  it("去掉开头的 ./", () => {
    assert.equal(cleanRelPath("./src/App.tsx"), "src/App.tsx");
  });

  it("把反斜杠统一成正斜杠", () => {
    assert.equal(cleanRelPath("src\\components\\Card.tsx"), "src/components/Card.tsx");
  });

  it("去掉开头的斜杠", () => {
    assert.equal(cleanRelPath("/src/App.tsx"), "src/App.tsx");
  });

  it("先剥 ./ 再统一分隔符（反斜杠开头的 .\\ 不剥离）", () => {
    assert.equal(cleanRelPath(" .\\src\\App.tsx "), "./src/App.tsx");
  });

  it("先剥 ./ 再转分隔符，残留首斜杠不会二次剥离", () => {
    assert.equal(cleanRelPath("./\\/src/App.tsx"), "/src/App.tsx");
  });
});

describe("hasErrors", () => {
  it("全是 warn 时为 false", () => {
    const issues: ValidationIssue[] = [
      { file: "-", level: "warn", message: "w", hint: "h" },
    ];
    assert.equal(hasErrors(issues), false);
  });

  it("只要有一个 error 就为 true", () => {
    const issues: ValidationIssue[] = [
      { file: "-", level: "warn", message: "w", hint: "h" },
      { file: "src/App.tsx", level: "error", message: "e", hint: "h" },
    ];
    assert.equal(hasErrors(issues), true);
  });

  it("空数组时为 false", () => {
    assert.equal(hasErrors([]), false);
  });
});

describe("formatIssuesForModel", () => {
  it("只格式化 error 级问题", () => {
    const issues: ValidationIssue[] = [
      { file: "src/App.tsx", level: "error", message: "缺少根组件", hint: "补上" },
      { file: "src/App.tsx", level: "warn", message: "未使用 Tailwind", hint: "可忽略" },
    ];
    const text = formatIssuesForModel(issues);
    assert.match(text, /缺少根组件/);
    assert.doesNotMatch(text, /未使用 Tailwind/);
  });

  it("按顺序编号", () => {
    const issues: ValidationIssue[] = [
      { file: "a.tsx", level: "error", message: "问题一", hint: "h1" },
      { file: "b.tsx", level: "error", message: "问题二", hint: "h2" },
    ];
    const text = formatIssuesForModel(issues);
    const firstIndex = text.indexOf("问题一");
    const secondIndex = text.indexOf("问题二");
    assert.ok(firstIndex > -1 && secondIndex > -1);
    assert.ok(text.indexOf("1.") < firstIndex);
    assert.ok(text.indexOf("2.") < secondIndex);
    assert.ok(firstIndex < secondIndex);
  });

  it("没有 error 时仍返回带说明的文本", () => {
    const text = formatIssuesForModel([]);
    assert.match(text, /必须修复/);
  });
});

describe("validateFiles 基础约束", () => {
  it("空文件列表报错", () => {
    const issues = validateFiles([]);
    assert.equal(issues.length, 1);
    assert.equal(issues[0].level, "error");
    assert.equal(hasErrors(issues), true);
  });

  it("缺少 src/App.tsx 报错", () => {
    const issues = validateFiles([file("src/components/Card.tsx", "export default 1;")]);
    assert.equal(
      issues.some((i) => i.level === "error" && i.file === "src/App.tsx"),
      true
    );
  });

  it("App.tsx 没有 export default 报错", () => {
    const issues = validateFiles([file("src/App.tsx", "function App() { return null; }")]);
    assert.equal(
      issues.some((i) => i.level === "error" && /export default/.test(i.message)),
      true
    );
  });

  it("App.tsx 调用 ReactDOM.createRoot 报错", () => {
    const issues = validateFiles([
      file("src/App.tsx", "export default function App(){ ReactDOM.createRoot(document.body); }"),
    ]);
    assert.equal(
      issues.some((i) => i.level === "error" && /createRoot/.test(i.message)),
      true
    );
  });

  it("完整合法项目零问题", () => {
    const issues = validateFiles([
      file("src/App.tsx", validApp),
      file("src/styles.css", "body { margin: 0; }"),
      file("src/components/Card.tsx", 'export function Card() { return <div className="p-2">hi</div>; }'),
    ]);
    assert.equal(issues.length, 0);
  });
});

describe("validateFiles 内容检查", () => {
  it("大括号不匹配报错", () => {
    const issues = validateFiles([file("src/App.tsx", "export default function App() { return null;")]);
    assert.equal(
      issues.some((i) => i.level === "error" && /大括号不匹配/.test(i.message)),
      true
    );
  });

  it("使用禁止的第三方库报错", () => {
    const issues = validateFiles([
      file("src/App.tsx", "import { X } from 'lucide-react';\nexport default function App(){return null;}"),
    ]);
    assert.equal(
      issues.some((i) => i.level === "error" && /禁止的第三方库/.test(i.message)),
      true
    );
  });

  it("react 与 react-dom 允许使用", () => {
    const issues = validateFiles([
      file("src/App.tsx", "import React from 'react';\nimport { useState } from 'react';\nexport default function App(){return null;}"),
    ]);
    assert.equal(issues.some((i) => /禁止的第三方库/.test(i.message)), false);
  });

  it("import 引用的本地文件不存在报错", () => {
    const issues = validateFiles([
      file("src/App.tsx", "import { Foo } from './Foo';\nexport default function App(){return null;}"),
    ]);
    assert.equal(
      issues.some((i) => i.level === "error" && /找不到对应文件/.test(i.message)),
      true
    );
  });

  it("import 引用的样式文件不存在报错", () => {
    const issues = validateFiles([
      file("src/App.tsx", "import './missing.css';\nexport default function App(){return null;}"),
    ]);
    assert.equal(
      issues.some((i) => i.level === "error" && /不存在的样式文件/.test(i.message)),
      true
    );
  });

  it("具名导入未被导出时报错", () => {
    const issues = validateFiles([
      file("src/App.tsx", "import { Nope } from './Foo';\nexport default function App(){return null;}"),
      file("src/Foo.ts", "export const Yes = 1;"),
    ]);
    assert.equal(
      issues.some((i) => i.level === "error" && /没有被导出/.test(i.message)),
      true
    );
  });

  it("具名导入被正确导出时通过", () => {
    const issues = validateFiles([
      file("src/App.tsx", "import { Yes } from './Foo';\nexport default function App(){return null;}"),
      file("src/Foo.ts", "export const Yes = 1;"),
    ]);
    assert.equal(issues.length, 0);
  });

  it("项目里有 css 但 App.tsx 未引入时 warn", () => {
    const issues = validateFiles([
      file("src/App.tsx", "export default function App(){return null;}"),
      file("src/styles.css", "body{margin:0}"),
    ]);
    assert.equal(
      issues.some((i) => i.level === "warn" && /没有 import 它/.test(i.message)),
      true
    );
    assert.equal(hasErrors(issues), false);
  });

  it("外链图片且未使用 Tailwind 时 warn", () => {
    const issues = validateFiles([
      file("src/App.tsx", 'export default function App(){return <img src="https://x.test/a.png" />;}'),
    ]);
    assert.equal(
      issues.some((i) => i.level === "warn" && /外链图片|外部图片链接/.test(i.message)),
      true
    );
  });
});
