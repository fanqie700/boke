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
  `git log -n 100 --date=short --pretty=format:"%H${SEP}%ad${SEP}%ct${SEP}%s${SEP}%an${REC}"`
);

let entries = [];

if (raw) {
  entries = raw
    .split(REC)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => {
      const [hash, date, ts, subject, author] = line.split(SEP);
      return {
        hash: (hash || "").slice(0, 7),
        date: (date || "").split(" ")[0],
        ts: Number(ts) || 0,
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
  groups.get(e.date).push({ hash: e.hash, ts: e.ts, ...p });
}

const buildDate = new Date();

function relDate(dateStr) {
  const target = new Date(`${dateStr}T00:00:00`);
  const diff = Math.floor((buildDate.getTime() - target.getTime()) / 86400000);
  if (diff <= 0) return "\u4eca\u5929";
  if (diff === 1) return "\u6628\u5929";
  if (diff < 7) return `${diff} \u5929\u524d`;
  if (diff < 30) return `${Math.floor(diff / 7)} \u5468\u524d`;
  if (diff < 365) return `${Math.floor(diff / 30)} \u4e2a\u6708\u524d`;
  return `${Math.floor(diff / 365)} \u5e74\u524d`;
}

function fmtDate(dateStr) {
  const [y, m, day] = dateStr.split("-");
  return `${y} \u5e74 ${Number(m)} \u6708 ${Number(day)} \u65e5`;
}

const releases = Array.from(groups.entries())
  .map(([date, items]) => {
    items.sort((a, b) => {
      if (a.ts !== b.ts) return b.ts - a.ts;
      return typeOrder(a.type) - typeOrder(b.type);
    });
    return {
      date,
      dateLabel: fmtDate(date),
      rel: relDate(date),
      items: items.map(({ ts, ...rest }) => rest),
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
  JSON.stringify(
    {
      generatedAt: buildDate.toISOString(),
      generatedAtLabel: fmtDate(buildDate.toISOString().slice(0, 10)),
      count: entries.length,
      releases,
    },
    null,
    2
  ),
  "utf8"
);

console.log(`[changelog] ${releases.length} 个版本 / ${entries.length} 条更新 -> src/data/changelog.json`);
