/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-12-01 22:37:29
 * @LastEditTime: 2026-12-01 22:53:34
 * @LastEditors: didan
 */
// 创建/更新管理员账号（邮箱 + 密码），自动加载 .env / .env.local
// 用法：ADMIN_EMAIL=xxx ADMIN_PASSWORD=xxx node scripts/create-admin.mjs
import { config } from "dotenv";
config({ path: ".env" });
config({ path: ".env.local", override: true });

import { randomBytes, scryptSync, randomUUID } from "node:crypto";
import pg from "pg";

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || "";
if (!email || !password) {
  console.error("用法: ADMIN_EMAIL=xxx ADMIN_PASSWORD=xxx node scripts/create-admin.mjs");
  process.exit(1);
}
if (password.length < 6) {
  console.error("密码至少需要 6 位");
  process.exit(1);
}

const { Client } = pg;
const client = new Client({
  connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL,
});

await client.connect();

const hashed = hashPassword(password);
const existing = await client.query('SELECT id FROM "User" WHERE email = $1', [email]);

if (existing.rows.length > 0) {
  await client.query(
    'UPDATE "User" SET password = $1, role = $2 WHERE id = $3',
    [hashed, "ADMIN", existing.rows[0].id]
  );
  
  console.log(`已更新为管理员: ${email}`);
} else {
  await client.query(
    'INSERT INTO "User" (id, email, name, password, role, "createdAt") VALUES ($1, $2, $3, $4, $5, $6)',
    [randomUUID(), email, "Admin", hashed, "ADMIN", new Date().toISOString()]
  );
  console.log(`已创建管理员: ${email}`);
}

await client.end();
