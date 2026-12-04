"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[global-error]", error);
  }, [error]);

  return (
    <html lang="zh-CN">
      <body style={styles.body}>
        <div style={styles.wrapper}>
          <h1 style={styles.title}>应用启动失败</h1>
          <p style={styles.desc}>
            页面在初始化时发生严重异常。请点击下方按钮重新加载，若问题持续存在，请稍后再试。
          </p>
          {error.digest && <p style={styles.digest}>错误编号：{error.digest}</p>}
          <button type="button" onClick={reset} style={styles.button}>
            重新加载
          </button>
        </div>
      </body>
    </html>
  );
}

const styles = {
  body: {
    margin: 0,
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#ffffff",
    color: "#111827",
    fontFamily:
      'ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
  } as const,
  wrapper: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 16,
    padding: "48px 24px",
    maxWidth: 480,
    textAlign: "center",
  } as const,
  title: {
    margin: 0,
    fontSize: 20,
    fontWeight: 700,
  } as const,
  desc: {
    margin: 0,
    fontSize: 14,
    lineHeight: 1.7,
    color: "#4b5563",
  } as const,
  digest: {
    margin: 0,
    fontSize: 12,
    color: "#71767f",
  } as const,
  button: {
    marginTop: 8,
    border: "none",
    borderRadius: 12,
    background: "#2563eb",
    color: "#ffffff",
    fontSize: 14,
    fontWeight: 600,
    padding: "10px 22px",
    cursor: "pointer",
  } as const,
};
