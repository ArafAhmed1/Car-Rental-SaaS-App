import { existsSync } from "node:fs";
import process from "node:process";
import { defineConfig } from "prisma/config";

for (const envFile of [".env.local", ".env"]) {
  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }
}

const directDatabaseUrl = process.env.DATABASE_URL_UNPOOLED;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  ...(directDatabaseUrl
    ? { datasource: { url: directDatabaseUrl } }
    : {}),
});
