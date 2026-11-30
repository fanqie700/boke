/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 17:51:16
 * @LastEditTime: 2026-11-30 17:51:21
 * @LastEditors: didan
 */
import { z } from "zod";

export const generatedFileSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
});

export const generateResponseSchema = z.object({
  files: z.array(generatedFileSchema).min(1),
  notes: z.string().optional(),
});

export type GeneratedFile = z.infer<typeof generatedFileSchema>;
export type GenerateResponse = z.infer<typeof generateResponseSchema>;