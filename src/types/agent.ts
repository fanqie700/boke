/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 17:42:09
 * @LastEditTime: 2026-11-30 17:42:36
 * @LastEditors: didan
 */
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