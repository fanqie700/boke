import { execSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const OUT = resolve(process.cwd(), "src/data/changelog.json");

function git(cmd) {
  try {
    return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

const SEP = "@@@FIELD@@@";
const REC = "@@@RECORD@@@";

const raw = git(
  `git log -n 80 --date=short --pretty=format:"%H${SEP}%ad${SEP}%s${SEP}%an${REC}"`
);

let entries = [];

if (raw) {
  entries = raw
    .split(REC)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => {
      const [hash, date, subject, author] = line.split(SEP);
      return {
        hash: (hash || "").slice(0, 7),
        date: date || "",
        subject: subject || "",
        author: author || "",
      };
    })
    .filter((e) => e.subject && !e.subject.startsWith("Merge"));
}

const TYPE_MAP = {
  feat: { type: "feature", label: "新功能", order: 0 },
  feature: { type: "feature", label: "新功能", order: 0 },
  fix: { type: "fix", label: "问题修复", order: 1 },
  hotfix: { type: "fix", label: "问题修复", order: 1 },
  perf: { type: "perf", label: "性能优化", order: 2 },
  refactor: { type: "refactor", label: "代码重构", order: 3 },
  style: { type: "style", label: "样式调整", order: 4 },
  docs: { type: "docs", label: "文档", order: 5 },
  chore: { type: "chore", label: "构建维护", order: 6 },
  test: { type: "test", label: "测试", order: 7 },
};

function parseSubject(subject) {
  const m = subject.match(/^(\w+)(?:\(([^)]+)\))?[!:]\s*(.+)$/);
  let type = "chore";
  let label = "其他更新";
  let text = subject;
  if (m) {
    const key = m[1].toLowerCase();
    const meta = TYPE_MAP[key];
    type = meta ? meta.type : "chore";
    label = meta ? meta.label : "其他更新";
    text = m[3];
    if (m[2]) text = `[${m[2]}] ${text}`;
  }
  return { type, label, text };
}

const typeOrder = (t) => {
  const found = Object.values(TYPE_MAP).find((v) => v.type === t);
  return found ? found.order : 99;
};

const groups = new Map();

for (const e of entries) {
  if (!groups.has(e.date)) groups.set(e.date, []);
  const p = parseSubject(e.subject);
  groups.get(e.date).push({ hash: e.hash, ...p });
}

const releases = Array.from(groups.entries())
  .map(([date, items]) => {
    items.sort((a, b) => typeOrder(a.type) - typeOrder(b.type));
    return {
      date,
      items,
      counts: items.reduce((acc, i) => {
        acc[i.type] = (acc[i.type] || 0) + 1;
        return acc;
      }, {}),
    };
  })
  .sort((a, b) => (a.date < b.date ? 1 : -1));

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  JSON.stringify({ generatedAt: new Date().toISOString(), count: entries.length, releases }, null, 2),
  "utf8"
);

console.log(`[changelog] ${releases.length} 个版本 / ${entries.length} 条更新 -> src/data/changelog.json`);
