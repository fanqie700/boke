/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-12-01 22:29:52
 * @LastEditTime: 2026-12-01 22:30:14
 * @LastEditors: didan
 */
import { randomBytes, scryptSync, timingSafeEqual } from "crypto";

// 生成「盐:哈希」格式的密码存储值
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

// 校验密码是否匹配
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const hashBuf = scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hash, "hex");
  return hashBuf.length === storedBuf.length && timingSafeEqual(hashBuf, storedBuf);
}