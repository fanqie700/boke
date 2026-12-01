import { PrismaClient } from "@prisma/client"; // 👈 改为这个
import { PrismaPg } from '@prisma/adapter-pg';

// 应用程序运行时，使用 DATABASE_URL（6543 端口，连接池）
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;