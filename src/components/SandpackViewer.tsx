"use client";

import {
  SandpackProvider,
  SandpackLayout,
  SandpackFileExplorer,
  SandpackCodeEditor,
  SandpackPreview,
} from "@codesandbox/sandpack-react";
import type { SandpackFiles } from "@codesandbox/sandpack-react";

export interface SandpackViewerProps {
  framework: "react-ts" | "vue" | "nextjs";
  files: SandpackFiles;
  entryFile?: string;
  activeFile?: string;
  showFileExplorer?: boolean;
  mobilePane?: "code" | "preview";
  pane?: "code" | "preview";
}

export default function SandpackViewer({
  framework,
  files,
  entryFile,
  activeFile,
  showFileExplorer = false,
  mobilePane,
  pane,
}: SandpackViewerProps) {
  const isSplit = mobilePane !== undefined;
  const isPaged = pane !== undefined;

  return (
    <SandpackProvider
      template={framework}
      files={files}
      theme="dark"
      style={{ height: "100%" }}
      customSetup={{ entry: entryFile }}
      options={{ activeFile: activeFile ?? entryFile }}
    >
      <SandpackLayout style={{ height: "100%", borderRadius: 0, border: "none" }}>
        {isPaged ? (
          pane === "preview" ? (
            <div className="h-full w-full" style={{ flex: 1 }}>
              <SandpackPreview
                style={{ height: "100%", width: "100%" }}
                showRefreshButton
                showOpenInCodeSandbox={false}
              />
            </div>
          ) : (
            <>
              <div className="hidden h-full md:block" style={{ flexShrink: 0 }}>
                <SandpackFileExplorer style={{ height: "100%", width: "170px" }} />
              </div>
              <div className="h-full" style={{ flex: 1 }}>
                <SandpackCodeEditor
                  style={{ height: "100%", width: "100%" }}
                  showTabs
                  showLineNumbers
                  wrapContent
                />
              </div>
            </>
          )
        ) : (
          <>
            {showFileExplorer && (
              <div className="hidden md:block h-full" style={{ flexShrink: 0 }}>
                <SandpackFileExplorer style={{ height: "100%", width: "180px" }} />
              </div>
            )}
            <div
              className={`h-full ${isSplit && mobilePane === "code" ? "flex-1" : isSplit ? "hidden" : ""} md:flex md:flex-1`}
            >
              <SandpackCodeEditor
                style={{ height: "100%", width: "100%" }}
                showTabs
                showLineNumbers
                wrapContent
              />
            </div>
            <div
              className={`h-full ${isSplit && mobilePane === "preview" ? "flex-1" : isSplit ? "hidden" : ""} md:flex`}
              style={{ flex: "1.2 1 0%" }}
            >
              <SandpackPreview
                style={{ height: "100%", width: "100%" }}
                showRefreshButton
                showOpenInCodeSandbox={false}
              />
            </div>
          </>
        )}
      </SandpackLayout>
    </SandpackProvider>
  );
}