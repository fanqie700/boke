export type Framework = "react-vite" | "nextjs" | "vue-vite";

export interface GenerateRequest {
  requirement: string;
  framework: Framework;
  imageDataUrl?: string;
}

export interface GeneratedFile {
  path: string;
  content: string;
}

export interface GenerateResponse {
  files: GeneratedFile[];
  notes?: string;
}