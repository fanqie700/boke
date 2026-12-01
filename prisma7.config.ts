/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 19:25:36
 * @LastEditTime: 2026-11-30 19:28:44
 * @LastEditors: didan
 */
import 'dotenv/config'
import { defineConfig, env} from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DIRECT_URL'), 
    // url: process.env.DATABASE_URL,
  },
})